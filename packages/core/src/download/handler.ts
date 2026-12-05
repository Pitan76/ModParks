import { and, desc, eq, isNull } from "drizzle-orm";
import type { Database } from "../db/client";
import { projectMembers, versions } from "../db/schema";
import { isAdminUser } from "../auth/roles";
import { findProjectPostById, findProjectPostBySlug } from "../queries/post";
import { readClientIp } from "../rate-limit";
import { decideCountable } from "./countPolicy";
import { shouldCountOnce } from "./dedupe";
import { recordVersionDownload } from "./counter";
import { r2PublicUrl } from "../r2";
import { readRuntimeConfig } from "../runtime/config";
import { effectiveMode, isFeatureEnabled } from "../runtime/features";
import { validateApiKey } from "../api-auth";
import { toStringArray } from "../utils/format";
import { parseCsvParam, type DownloadPreference } from "../utils/downloadUrl";
import { recordProjectDownload } from "../services/rewardMetrics";
import { recordModerationAudit } from "../services/moderationAudit";

/**
 * GET /api/download の本体。本体（Next）と modparks-api の両方から呼ぶ。
 *
 * - versionId 指定で該当バージョン、slug 指定でそのプロジェクトの最新バージョン
 * - ダウンロード数を計上する（silent=1 かつ管理者なら計上しない）
 * - R2 のファイル URL または外部 URL へリダイレクトする
 *
 * 計上の判定に使う DDoS 状態と Bot 判定は、req のヘッダ（countPolicy.ts）で受け取る。
 * 呼び出し側は、クライアントが送った同名ヘッダを必ず上書きしてから渡すこと。
 */
export type DownloadContext = {
  db: Database;
  kv: KVNamespace;
  /** R2_PUBLIC_URL */
  r2PublicUrl: string | undefined;
  /** セッションからユーザー ID を取り出す。API キーはこちらで見る */
  readSessionUserId: () => Promise<string | null>;
};

/** 未公開扱いのステータス（直リンクでも認可が必要） */
const RESTRICTED_STATUSES = new Set(["draft", "private"]);

/** 同一IP・同一バージョンを二重に数えない窓 */
const DEDUPE_WINDOW_SEC = 10 * 60;

/**
 * ダウンロード要求元とプロジェクトの関係。
 *
 * アクセス可否とカウント除外は範囲が異なる。管理者は運営上あらゆるファイルを
 * 取得できる必要があるが、そのダウンロードは「関係者の自己ダウンロード」ではないので
 * 集計からは外さない。
 */
type Relation = {
  /** 未公開・アーカイブ済み・malicious なファイルを取得できるか（作者・メンバー・管理者） */
  canAccessRestricted: boolean;
  /** ダウンロード数の集計から除外するか（作者・メンバーのみ） */
  excludedFromCount: boolean;
  /** サイト管理者か。silent パラメータの許可判定に使う */
  isAdmin: boolean;
};

const json = (body: unknown, status: number, headers?: HeadersInit) => Response.json(body, { status, headers });

async function isDownloadEnabled(kv: KVNamespace): Promise<boolean> {
  const config = await readRuntimeConfig(kv);
  if (effectiveMode(config) !== "NORMAL") return false;

  return isFeatureEnabled(config, "download");
}

/** ダウンロード要求元のユーザーID（セッション or APIキー）。どちらも無ければ null */
async function resolveRequesterId(ctx: DownloadContext, req: Request): Promise<string | null> {
  const sessionUserId = await ctx.readSessionUserId();
  if (sessionUserId) return sessionUserId;

  const apiAuth = await validateApiKey(ctx.db, req);

  return apiAuth.valid && apiAuth.userId ? apiAuth.userId : null;
}

async function resolveRelation(db: Database, project: { id: string; authorId: string }, userId: string | null): Promise<Relation> {
  if (!userId) return { canAccessRestricted: false, excludedFromCount: false, isAdmin: false };

  const isAdmin = await isAdminUser(db, userId);
  if (project.authorId === userId) return { canAccessRestricted: true, excludedFromCount: true, isAdmin };

  const member = await db
    .select({ userId: projectMembers.userId })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, project.id), eq(projectMembers.userId, userId)))
    .get();
  if (member) return { canAccessRestricted: true, excludedFromCount: true, isAdmin };

  return { canAccessRestricted: isAdmin, excludedFromCount: false, isAdmin };
}

/**
 * 公開されていない（＝当事者しか触れないはずの）ファイルか。
 * 下書き・非公開プロジェクト、アーカイブ済みバージョン、危険と判定されたファイルが該当する。
 */
function isRestrictedContent(project: { visibility: string }, version: { archivedAt: Date | null; scanStatus: string }): boolean {
  return RESTRICTED_STATUSES.has(project.visibility) || !!version.archivedAt || version.scanStatus === "malicious";
}

/** バージョンが絞り込み条件（ローダー / MCバージョン）に合致するか */
function matchesPreference(version: { loaders: string | null; mcVersions: string | null }, pref: DownloadPreference): boolean {
  const loaderOk = !pref.loaders?.length || toStringArray(version.loaders).some((l) => pref.loaders!.includes(l));
  const mcOk = !pref.mcVersions?.length || toStringArray(version.mcVersions).some((v) => pref.mcVersions!.includes(v));

  return loaderOk && mcOk;
}

/**
 * プロジェクトの最新（アーカイブ済みを除く）バージョンを取得する。
 * 絞り込み条件に合致するものを優先し、無ければ単純な最新版を返す。
 */
async function getLatestVersion(db: Database, slug: string, pref: DownloadPreference) {
  const project = await findProjectPostBySlug(db, slug);
  if (!project) return undefined;

  const candidates = await db
    .select()
    .from(versions)
    .where(and(eq(versions.projectId, project.id), isNull(versions.archivedAt)))
    .orderBy(desc(versions.createdAt))
    .all();

  return candidates.find((v) => matchesPreference(v, pref)) ?? candidates[0];
}

/**
 * ダウンロードを統計へ計上する。
 *
 * 累積カウンタは Cron が反映するため、ここでは日次バッファへ積むだけに留める。
 * 計上は配布の付随処理なので、失敗しても呼び出し元へは伝播させない。
 * 数字が欠けることより、ファイルを配れなくなることの方が害が大きい。
 */
async function countDownload(db: Database, req: Request, versionId: string, projectId: string, rel: { excludedFromCount: boolean; silent: boolean }) {
  if (!decideCountable(req.headers, rel).countable) return;

  try {
    if (!await shouldCountOnce(`dl:${versionId}:${readClientIp(req.headers)}`, DEDUPE_WINDOW_SEC)) return;

    await recordVersionDownload(db, versionId, projectId);
    // 還元の配分計算は累積カウンタから期間差分を取れないため、日次でも積む
    await recordProjectDownload(db, projectId);
  } catch (err) {
    console.error("[DOWNLOAD] Failed to record download:", err);
  }
}

async function findVersion(db: Database, params: URLSearchParams) {
  const versionId = params.get("versionId");
  if (versionId) return db.select().from(versions).where(eq(versions.id, versionId)).get();

  return getLatestVersion(db, params.get("slug")!, {
    loaders: parseCsvParam(params.get("loaders")),
    mcVersions: parseCsvParam(params.get("mcVersions")),
  });
}

/** 認可・監査・計上を済ませ、配布先へのリダイレクトを返す */
async function serve(ctx: DownloadContext, req: Request, version: NonNullable<Awaited<ReturnType<typeof findVersion>>>) {
  const project = await findProjectPostById(ctx.db, version.projectId);
  if (!project) return json({ error: "Not found" }, 404);

  const requesterId = await resolveRequesterId(ctx, req);
  const relation = await resolveRelation(ctx.db, project, requesterId);

  // 未公開・アーカイブ済みは作者・メンバー・管理者のみ。public / unlisted は直リンクで誰でも取得できる
  if ((RESTRICTED_STATUSES.has(project.visibility) || version.archivedAt) && !relation.canAccessRestricted) return json({ error: "Not found" }, 404);
  // 誤検知の可能性があるため、作者・メンバー・管理者は検証目的で取得できる
  if (version.scanStatus === "malicious" && !relation.canAccessRestricted) return json({ error: "Download blocked by security scan" }, 403);

  // 一般利用者が silent=1 でカウントを回避できないよう、管理者のみ有効
  const silent = new URL(req.url).searchParams.get("silent") === "1" && relation.isAdmin;

  // 管理者は運用上あらゆるファイルを取得できるため、「取得したこと」を後から説明できるよう残す
  if (isRestrictedContent(project, version) && relation.isAdmin && !relation.excludedFromCount && requesterId) {
    await recordModerationAudit(ctx.db, "restricted_access", version.id, requesterId, {
      projectId: project.id, projectSlug: project.slug, visibility: project.visibility,
      archived: !!version.archivedAt, scanStatus: version.scanStatus, silent,
    });
  }

  await countDownload(ctx.db, req, version.id, project.id, { excludedFromCount: relation.excludedFromCount, silent });

  const fileUrl = version.fileUrl.startsWith("http") ? version.fileUrl : r2PublicUrl(ctx.r2PublicUrl, version.fileUrl);

  // 公開 URL が未設定の環境では相対パス（/api/r2/...）になるため、要求元を基準に絶対化する
  return Response.redirect(new URL(fileUrl, req.url).toString(), 302);
}

export async function handleDownload(ctx: DownloadContext, req: Request): Promise<Response> {
  if (!await isDownloadEnabled(ctx.kv)) return json({ error: "Downloads are temporarily disabled" }, 503, { "Retry-After": "3600" });

  const params = new URL(req.url).searchParams;
  if (!params.get("versionId") && !params.get("slug")) return json({ error: "Missing versionId or slug" }, 400);

  // DB 境界。失敗の詳細は利用者へ出さずログにだけ残す
  try {
    const version = await findVersion(ctx.db, params);
    if (!version) return json({ error: "Version not found" }, 404);

    return await serve(ctx, req, version);
  } catch (error) {
    console.error("Download error:", error);
    return json({ error: "Internal server error" }, 500);
  }
}
