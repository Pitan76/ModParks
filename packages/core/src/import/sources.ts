import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { posts, projects, userSettings } from "@modparks/core/db/schema";
import { fetchCfAuthorProjects } from "@modparks/core/curseforge";
import { CONTENT_TYPES, type ContentType } from "@modparks/core/data/projectTypes";
import type { ServerErrorTranslator } from "@modparks/core/i18n/serverErrors";

/**
 * 一括インポートの候補（Modrinth・CurseForge の自分のプロジェクト）を取得する。
 * Next の Server Action と modparks-api の両方から呼ぶ。
 */

export interface ImportedProject {
  id: string;
  name: string;
  slug: string;
  description: string;
  type: ContentType;
  license?: string;
  sourceUrl?: string;
  issueTrackerUrl?: string;
  websiteUrl?: string;
  iconUrl?: string;
}

/**
 * 取得の結果。例外にすると本番では文言が秘匿されるため、エラーもデータとして返す。
 */
export type FetchProjectsResult = { ok: true; projects: ImportedProject[] } | { ok: false; error: string };

export type ImportDeps = {
  db: Database;
  t: ServerErrorTranslator;
  /** CurseForge のコンソールキー。渡さなければ process.env から取る（Next 側） */
  curseforgeApiKey?: string;
};

/** 想定内のエラー（利用者に文言をそのまま見せてよい） */
class ImportError extends Error {}

const MODRINTH_API = "https://api.modrinth.com/v2";
const UA = "ModParks/1.0";

/** ImportError は利用者向けの文言、それ以外は汎用の文言とサーバーログにする */
function toFetchResult(t: ServerErrorTranslator, source: string, err: unknown): FetchProjectsResult {
  if (err instanceof ImportError) return { ok: false, error: err.message };
  console.error(`[import] Unexpected error while fetching ${source} projects:`, err);
  const detail = err instanceof Error ? err.message : String(err);

  return { ok: false, error: `${t("import.fetchFailed")} (${source}): ${detail}` };
}

/** 既に ModParks にあるものは候補から外す（外部 ID とスラッグの両方で照合） */
async function existingKeys(db: Database, column: "modrinthId" | "curseforgeId") {
  const rows = await db.select({ externalId: projects[column], slug: posts.slug }).from(projects).innerJoin(posts, eq(posts.id, projects.id)).all();

  return {
    ids: new Set(rows.map((p: { externalId: string | null }) => p.externalId).filter(Boolean)),
    slugs: new Set(rows.map((p: { slug: string }) => p.slug).filter(Boolean)),
  };
}

async function modrinthGet<T>(t: ServerErrorTranslator, apiKey: string, path: string, label: string): Promise<T> {
  const res = await fetch(`${MODRINTH_API}${path}`, { headers: { Authorization: apiKey, "User-Agent": UA } });
  if (res.ok) return (await res.json()) as T;

  const errorText = await res.text().catch(() => "Could not read error body");
  console.error(`Modrinth API Error (${label}):`, res.status, errorText);
  if (res.status === 401) throw new ImportError(t("import.modrinthAuthFailed"));
  throw new ImportError(`Failed to fetch Modrinth ${label}. Status: ${res.status}`);
}

type ModrinthProject = {
  id: string; title: string; slug: string; description: string; project_type: string;
  license?: { name?: string }; source_url?: string; issues_url?: string; icon_url?: string;
};

async function loadModrinthProjects(deps: ImportDeps, userId: string): Promise<ImportedProject[]> {
  const settings = await deps.db.select().from(userSettings).where(eq(userSettings.userId, userId)).get();
  const apiKey = settings?.modrinthApiKey?.trim();
  if (!apiKey) throw new ImportError(deps.t("import.modrinthKeyMissing"));

  const user = await modrinthGet<{ id: string }>(deps.t, apiKey, "/user", "user");
  const list = await modrinthGet<ModrinthProject[]>(deps.t, apiKey, `/user/${user.id}/projects`, "projects");
  const existing = await existingKeys(deps.db, "modrinthId");

  return list
    .map((p): ImportedProject => ({
      id: p.id, name: p.title, slug: p.slug, description: p.description,
      type: p.project_type === "plugin" ? "plugin" : "mod",
      license: p.license?.name, sourceUrl: p.source_url, issueTrackerUrl: p.issues_url,
      websiteUrl: `https://modrinth.com/mod/${p.slug}`, iconUrl: p.icon_url,
    }))
    .filter((p) => !existing.ids.has(p.id) && !existing.slugs.has(p.slug));
}

/**
 * 所有確認済みの CurseForge 作者 ID。未確認なら ImportError。
 * @param detail 設定画面へ誘導する長い文言にするか
 */
export async function verifiedCfAuthorId(deps: ImportDeps, userId: string, detail: boolean): Promise<string> {
  const settings = await deps.db.select().from(userSettings).where(eq(userSettings.userId, userId)).get();
  if (!settings?.curseforgeVerifiedAt || !settings.curseforgeAuthorId) {
    throw new ImportError(deps.t(detail ? "import.curseforgeNotVerifiedDetail" : "import.curseforgeNotVerified"));
  }

  return settings.curseforgeAuthorId;
}

async function loadCurseForgeProjects(deps: ImportDeps, userId: string): Promise<ImportedProject[]> {
  // 所有確認済みの作者 ID に紐づくプロジェクトのみを一覧する
  const list = await fetchCfAuthorProjects(await verifiedCfAuthorId(deps, userId, true), deps.curseforgeApiKey);
  const existing = await existingKeys(deps.db, "curseforgeId");

  return list
    .map((p): ImportedProject => ({
      id: p.id.toString(), name: p.name, slug: p.slug, description: p.summary ?? "",
      // classId 6 は Mods。検索 API からは細かい種別が取れないため、それ以外はプラグインとして扱う
      type: p.classId === 6 || p.classId === 17 ? "mod" : "plugin",
      // 検索 API はライセンスを返さない
      license: "All Rights Reserved",
      sourceUrl: p.links?.sourceUrl, issueTrackerUrl: p.links?.issuesUrl, websiteUrl: p.links?.websiteUrl, iconUrl: p.logo?.url,
    }))
    .filter((p) => !existing.ids.has(p.id) && !existing.slugs.has(p.slug));
}

/** 外部サービスとの通信の失敗を、画面に出せる結果へ変える */
async function capture(t: ServerErrorTranslator, source: string, load: () => Promise<ImportedProject[]>): Promise<FetchProjectsResult> {
  try {
    return { ok: true, projects: await load() };
  } catch (err) {
    return toFetchResult(t, source, err);
  }
}

export const fetchModrinthProjects = (deps: ImportDeps, userId: string) =>
  capture(deps.t, "Modrinth", () => loadModrinthProjects(deps, userId));

export const fetchCurseForgeProjects = (deps: ImportDeps, userId: string) =>
  capture(deps.t, "CurseForge", () => loadCurseForgeProjects(deps, userId));

/** ImportError かどうか。インポート実行側で利用者向けの文言を取り出すために使う */
export const isImportError = (err: unknown): err is Error => err instanceof ImportError;

const optionalString = (v: unknown) => v === undefined || v === null || typeof v === "string";

/** API の入口から来る候補は型を信用できないため、登録前に確かめる */
export function isImportedProject(value: unknown): value is ImportedProject {
  if (typeof value !== "object" || value === null) return false;
  const p = value as Record<string, unknown>;

  return typeof p.id === "string" && typeof p.name === "string" && typeof p.slug === "string" && typeof p.description === "string"
    && (CONTENT_TYPES as readonly unknown[]).includes(p.type)
    && [p.license, p.sourceUrl, p.issueTrackerUrl, p.websiteUrl, p.iconUrl].every(optionalString);
}
