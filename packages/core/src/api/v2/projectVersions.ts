import { and, desc, eq, getTableColumns, isNull } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import type { Database } from "@modparks/core/db/client";
import { posts, projects, projectDependencies, versions, projectMembers, versionLoaders, versionMcVersions } from "@modparks/core/db/schema";
import { validateApiKey } from "@modparks/core/api-auth";
import { displayDownloadsSql } from "@modparks/core/queries/versionList";
import { dependencyAppliesToLoaders, parseDependencyLoaders } from "@modparks/core/dependencies/scope";
import type { ApiVersion, ApiVersionDependency } from "@modparks/core/types/api";
import { createVersionSchema } from "@modparks/core/validations";
import { withPublicCache } from "@modparks/core/http/cache";
import { chunkRows } from "@modparks/core/db/chunkRows";
import { findProjectPostBySlug } from "@modparks/core/queries/post";
import { canManagePost } from "@modparks/core/auth/postAccess";
import { notifyNewVersion } from "@modparks/core/notifications/dispatch";
import { scanVersionFile, type VersionScanContext } from "@modparks/core/versions/scan";
import type { ApiContext } from "@modparks/core/api/context";
import { resolveVersionFile, type VersionFile, type VersionUploadContext } from "@modparks/core/api/v2/versionUpload";

/**
 * GET/POST /api/v2/projects/:slug/versions（v1 も同じ形）。
 * バージョンには title/body 系のリネーム対象が無いため、ApiVersion は v1/v2 で同一。
 */
export type VersionApiContext = ApiContext & {
  upload: VersionUploadContext;
  scan: VersionScanContext;
  /** 応答後に回す処理を預ける。Next は after()、modparks-api は waitUntil に渡す */
  defer: (task: () => Promise<void>) => void;
  /** 登録後のキャッシュ無効化。Next の revalidatePath のように、仕組みのある側だけが渡す */
  onChanged?: (projectSlug: string) => void;
};

type Params = { slug: string };
type ProjectPost = NonNullable<Awaited<ReturnType<typeof findProjectPostBySlug>>>;

const notFound = () => Response.json({ error: "Project not found" }, { status: 404 });

/** 非公開プロジェクトは、API キーの持ち主が作者かメンバーのときだけ見せる */
async function canViewPrivate(db: Database, request: Request, project: ProjectPost): Promise<boolean> {
  const auth = await validateApiKey(db, request);
  if (!auth.valid || !auth.userId) return false;
  if (project.authorId === auth.userId) return true;

  const member = await db.select().from(projectMembers)
    .where(and(eq(projectMembers.projectId, project.id), eq(projectMembers.userId, auth.userId))).limit(1);
  return member.length > 0;
}

function loadVersions(db: Database, projectId: string) {
  return db
    .select({
      ...getTableColumns(versions),
      // 累積カウンタに未反映の分を足す。画面と同じ数字を返すため
      downloads: displayDownloadsSql,
    })
    .from(versions)
    .where(and(eq(versions.projectId, projectId), isNull(versions.archivedAt)))
    .orderBy(desc(versions.createdAt));
}

function loadDependencies(db: Database, projectId: string) {
  return db
    .select({
      versionId: projectDependencies.versionId,
      dependencyType: projectDependencies.dependencyType,
      externalUrl: projectDependencies.externalUrl,
      externalName: projectDependencies.externalName,
      loaders: projectDependencies.loaders,
      targetSlug: posts.slug,
      targetTitle: posts.title,
    })
    .from(projectDependencies)
    .leftJoin(projects, eq(projectDependencies.targetProjectId, projects.id))
    .leftJoin(posts, eq(posts.id, projects.id))
    .where(eq(projectDependencies.projectId, projectId))
    .all();
}

type VersionRow = Awaited<ReturnType<typeof loadVersions>>[number];
type DependencyRow = Awaited<ReturnType<typeof loadDependencies>>[number];

const toApiDependency = (d: DependencyRow): ApiVersionDependency => ({
  dependencyType: d.dependencyType,
  projectSlug: d.targetSlug ?? null,
  projectTitle: d.targetTitle ?? null,
  externalUrl: d.externalUrl,
  externalName: d.externalName,
  versionScoped: !!d.versionId,
  loaders: parseDependencyLoaders(d.loaders),
});

function toApiVersion(v: VersionRow, dependencyRows: DependencyRow[]): ApiVersion {
  const loaders = JSON.parse(v.loaders);
  return {
    id: v.id,
    versionNumber: v.versionNumber,
    changelog: v.changelog,
    releaseChannel: v.releaseChannel,
    fileSize: v.fileSize,
    fileSha256: v.fileSha256,
    fileName: v.fileName,
    downloads: v.downloads,
    createdAt: v.createdAt ? new Date(v.createdAt).getTime() : 0,
    loaders,
    mcVersions: JSON.parse(v.mcVersions),
    fileUrl: `/api/download?versionId=${v.id}`,
    // バージョン限定のものと、プロジェクト全体のものを両方返す。
    // 全体側にプラットフォーム指定があるものは、そのバージョンのローダーに合うものだけ
    dependencies: dependencyRows
      .filter((d) => d.versionId === null || d.versionId === v.id)
      .filter((d) => dependencyAppliesToLoaders(parseDependencyLoaders(d.loaders), loaders))
      .map(toApiDependency),
  };
}

export async function get(ctx: ApiContext, request: Request, { slug }: Params) {
  const project = await findProjectPostBySlug(ctx.db, slug);
  if (!project) return notFound();
  if (project.visibility !== "public" && !(await canViewPrivate(ctx.db, request, project))) return notFound();

  const [results, dependencyRows] = await Promise.all([loadVersions(ctx.db, project.id), loadDependencies(ctx.db, project.id)]);

  return withPublicCache(Response.json({ data: results.map((v) => toApiVersion(v, dependencyRows)) }));
}

/** カンマ区切りと複数指定のどちらでも受ける（CLI と curl の両方から使われるため） */
const parseArrayField = (formData: FormData, key: string): string[] =>
  formData.getAll(key).flatMap((v) => String(v).split(",").map((s) => s.trim()).filter(Boolean));

async function canUpload(db: Database, project: ProjectPost, userId: string) {
  if (project.authorId === userId) return canManagePost(project, { userId, isAdmin: false });

  const members = await db.select({ userId: projectMembers.userId }).from(projectMembers).where(eq(projectMembers.projectId, project.id)).all();
  return canManagePost({ ...project, memberIds: members.map((m: { userId: string }) => m.userId) }, { userId, isAdmin: false });
}

type VersionInput = { versionNumber: string; mcVersions: string[]; loaders: string[]; changelog?: string; releaseChannel: string };

async function insertVersion(db: Database, project: ProjectPost, userId: string, input: VersionInput, file: VersionFile, fileSha256: string | null) {
  const id = createId();
  await db.insert(versions).values({
    id,
    versionNumber: input.versionNumber,
    mcVersions: JSON.stringify(input.mcVersions),
    loaders: JSON.stringify(input.loaders),
    changelog: input.changelog || "",
    releaseChannel: input.releaseChannel,
    ...file,
    fileSha256,
    projectId: project.id,
    // 信頼スコアの加点・減点は実行者本人に効かせる。省くと投稿者へフォールバックし、
    // メンバーが API から上げたファイルの責任がオーナーに乗る
    uploaderId: userId,
    createdAt: new Date(),
  }).run();

  // バージョン追加はプロジェクトの更新とみなす
  await db.update(posts).set({ updatedAt: new Date() }).where(eq(posts.id, project.id)).run();
  for (const chunk of chunkRows(input.loaders ?? [], 2)) await db.insert(versionLoaders).values(chunk.map((loader) => ({ versionId: id, loader }))).run();
  for (const chunk of chunkRows(input.mcVersions ?? [], 2)) await db.insert(versionMcVersions).values(chunk.map((mc) => ({ versionId: id, mcVersion: mc }))).run();

  return id;
}

export async function post(ctx: VersionApiContext, request: Request, { slug }: Params) {
  const auth = await validateApiKey(ctx.db, request);
  if (!auth.valid || !auth.userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const project = await findProjectPostBySlug(ctx.db, slug);
  if (!project) return notFound();
  if (!(await canUpload(ctx.db, project, auth.userId))) return Response.json({ error: "Forbidden: You don't have permission to upload to this project" }, { status: 403 });

  const formData = await request.formData().catch(() => null);
  if (!formData) return Response.json({ error: "Invalid form data" }, { status: 400 });

  const parsed = createVersionSchema.safeParse({
    versionNumber: formData.get("versionNumber"),
    mcVersions: parseArrayField(formData, "mcVersions"),
    loaders: parseArrayField(formData, "loaders"),
    changelog: formData.get("changelog") || "",
    releaseChannel: formData.get("releaseChannel") ?? undefined,
  });
  if (!parsed.success) return Response.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });

  const file = await resolveVersionFile(ctx.upload, ctx.db, auth.userId, project, formData);
  if (file instanceof Response) return file;

  const id = await insertVersion(ctx.db, project, auth.userId, parsed.data, file, formData.get("fileSha256") as string | null);

  // UI 経由と同じ検査・通知を必ず通す。省くと scan_status が pending のまま配布され、
  // /api/download の malicious 遮断をすり抜ける
  ctx.defer(async () => {
    await scanVersionFile(ctx.scan, id, file.fileUrl, file.fileName);
    await notifyNewVersion(ctx.scan.notify, project, parsed.data.versionNumber);
  });
  ctx.onChanged?.(project.slug);

  return Response.json({ success: true, versionId: id }, { status: 201 });
}
