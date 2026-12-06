import type { Database } from "@modparks/core/db/client";
import { posts, ideas, favorites, comments as commentsTable, users, userProfiles, versions, versionIdeas, projects } from "@modparks/core/db/schema";
import { eq, and, or, sql, desc, isNull, inArray } from "drizzle-orm";
import { getProjectsByIds } from "@modparks/core/queries/projectQuery";
import { resolveDisplayContent } from "@modparks/core/translation/display";
import { selectTags, selectPlatforms } from "@modparks/core/queries/masterData";
import { isAdminUser } from "@modparks/core/auth/roles";
import { isListedVisibility } from "./projectDetail";

/** アイデアに紐づくバージョンと、そのアイデアを元に作られたプロジェクトを1つのリストへ統合する。 */
function mergeResolvedProjects(
  linkedVersions: Awaited<ReturnType<typeof fetchLinked>>[0][],
  sourceIdeaProjects: Awaited<ReturnType<typeof fetchSource>>[0][]
) {
  const map = new Map<string, {
    projectId: string;
    projectName: string;
    projectSlug: string;
    projectDescription: string | null;
    versionNumber: string | null;
  }>();

  for (const p of sourceIdeaProjects) {
    map.set(p.projectId, { ...p, versionNumber: null });
  }
  for (const v of linkedVersions) {
    const existing = map.get(v.projectId);
    if (!existing) {
      map.set(v.projectId, {
        projectId: v.projectId,
        projectName: v.projectName,
        projectSlug: v.projectSlug,
        projectDescription: v.projectDescription,
        versionNumber: v.versionNumber,
      });
    } else if (!existing.versionNumber) {
      existing.versionNumber = v.versionNumber;
    }
  }
  return Array.from(map.values());
}

function fetchLinked(db: Database, id: string) {
  return db
    .select({
      versionId: versions.id,
      versionNumber: versions.versionNumber,
      projectId: posts.id,
      projectName: posts.title,
      projectSlug: posts.slug,
      projectDescription: posts.body,
    })
    .from(versionIdeas)
    .innerJoin(versions, eq(versionIdeas.versionId, versions.id))
    .innerJoin(projects, eq(versions.projectId, projects.id))
    .innerJoin(posts, eq(posts.id, projects.id))
    .where(eq(versionIdeas.ideaId, id))
    .all();
}

function fetchSource(db: Database, id: string) {
  return db
    .select({
      projectId: posts.id,
      projectName: posts.title,
      projectSlug: posts.slug,
      projectDescription: posts.body,
    })
    .from(projects)
    .innerJoin(posts, eq(posts.id, projects.id))
    .where(eq(projects.sourceIdeaId, id))
    .all();
}

export interface GetIdeaDetailOptions {
  /** コメントの親(スレッド)を何件取得するか。未指定なら全件 */
  commentsLimit?: number;
  /** 表示ロケール。関連プロジェクトのカードを訳文で出すために使う */
  locale?: string;
}

/** 閲覧者によって変わる値（いいね済みか等）は読まない。ページの HTML を誰が見ても同じにするため */
export async function getIdeaDetail(db: Database, id: string, options: GetIdeaDetailOptions = {}) {

  const ideaDataResult = await db
    .select({
      id: posts.id,
      slug: posts.slug,
      title: posts.title,
      content: posts.body,
      contentFormat: posts.bodyFormat,
      status: ideas.status,
      visibility: posts.visibility,
      sourceLocale: posts.sourceLocale,
      aiTranslationEnabled: posts.aiTranslationEnabled,
      createdAt: posts.createdAt,
      updatedAt: posts.updatedAt,
      authorId: users.id,
      authorName: userProfiles.displayName,
      authorAvatar: userProfiles.avatarUrl,
      authorUsername: userProfiles.username,
      mcVersions: ideas.mcVersions,
      loaders: ideas.loaders,
    })
    .from(posts)
    .innerJoin(ideas, eq(ideas.id, posts.id))
    .innerJoin(users, eq(posts.authorId, users.id))
    .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(and(eq(posts.kind, "idea"), or(eq(posts.slug, id), eq(posts.previousSlug, id))))
    .get();

  if (!ideaDataResult) return null;

  // 以降は slug ではなく実体の id で引く
  const postId = ideaDataResult.id;

  const [likesData, ideaTagsResult] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(favorites).where(eq(favorites.postId, postId)).get(),
    db.select({ tag: sql<string>`tag` }).from(sql`idea_tags`).where(sql`idea_id = ${postId}`).all(),
  ]);

  const ideaData = {
    ...ideaDataResult,
    tags: (ideaTagsResult || []).map((t) => t.tag),
  };

  // 本文だけ表示ロケールの訳文に切り替える。タイトルはプロジェクトと同じく訳さない
  const display = options.locale
    ? await resolveDisplayContent(db, { ...ideaDataResult, body: ideaDataResult.content, bodyFormat: ideaDataResult.contentFormat }, options.locale)
    : null;

  const commentSelection = {
    id: commentsTable.id,
    content: commentsTable.content,
    contentFormat: commentsTable.contentFormat,
    createdAt: commentsTable.createdAt,
    updatedAt: commentsTable.updatedAt,
    parentId: commentsTable.parentId,
    authorId: commentsTable.authorId,
    authorName: userProfiles.displayName,
    authorAvatar: userProfiles.avatarUrl,
    authorUsername: userProfiles.username,
  };

  const [totalCommentThreadsResult, commentRoots] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)` })
      .from(commentsTable)
      .where(and(eq(commentsTable.postId, postId), isNull(commentsTable.parentId)))
      .get(),
    db
      .select(commentSelection)
      .from(commentsTable)
      .innerJoin(users, eq(commentsTable.authorId, users.id))
      .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
      .where(and(eq(commentsTable.postId, postId), isNull(commentsTable.parentId)))
      .orderBy(desc(commentsTable.createdAt))
      .limit(options.commentsLimit ?? 20)
      .all(),
  ]);

  const totalCommentThreads = totalCommentThreadsResult?.count ?? 0;
  const rootIds = commentRoots.map((r) => r.id);
  const commentReplies = rootIds.length === 0 ? [] : await db
    .select(commentSelection)
    .from(commentsTable)
    .innerJoin(users, eq(commentsTable.authorId, users.id))
    .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(inArray(commentsTable.parentId, rootIds))
    .orderBy(desc(commentsTable.createdAt))
    .all();

  const comments = [...commentRoots, ...commentReplies];

  const [linkedVersions, sourceIdeaProjects] = await Promise.all([
    fetchLinked(db, postId),
    fetchSource(db, postId),
  ]);

  const merged = mergeResolvedProjects(linkedVersions, sourceIdeaProjects);
  const projectIds = merged.map((p) => p.projectId);
  const projectDetails = await getProjectsByIds(db, projectIds, options.locale);

  const resolvedProjects = projectDetails.map((detail) => {
    const m = merged.find((p) => p.projectId === detail.id);
    return {
      ...detail,
      versionNumber: m?.versionNumber ?? null,
    };
  });

  return {
    ideaData,
    display,
    initialCount: likesData?.count || 0,
    comments,
    totalCommentThreads,
    resolvedProjects,
  };
}

export type IdeaDetail = NonNullable<Awaited<ReturnType<typeof getIdeaDetail>>>;

/** 詳細ページの本文と、作者用の編集ダイアログが選択肢に使うマスタ */
export async function loadIdeaDetail(db: Database, id: string, options: GetIdeaDetailOptions) {
  const [detail, availableTags, availablePlatforms] = await Promise.all([
    getIdeaDetail(db, id, options), selectTags(db), selectPlatforms(db),
  ]);
  return detail ? { ...detail, availableTags, availablePlatforms } : null;
}

export type IdeaDetailData = NonNullable<Awaited<ReturnType<typeof loadIdeaDetail>>>;
export type IdeaDetailResult = { status: "ok"; data: IdeaDetailData } | { status: "notFound" };

/**
 * HTML の無いアイデアのページ（下書き・非公開・ビルド後の新規）をブラウザで出すための詳細データ。
 * 下書き・非公開は作者と管理者にだけ返し、それ以外には存在を明かさない。
 */
export async function ideaDetailPage(db: Database, id: string, userId: string | null, options: GetIdeaDetailOptions): Promise<IdeaDetailResult> {
  const data = await loadIdeaDetail(db, id, options);
  if (!data) return { status: "notFound" };
  if (isListedVisibility(data.ideaData.visibility ?? "public")) return { status: "ok", data };
  if (userId && (data.ideaData.authorId === userId || await isAdminUser(db, userId))) return { status: "ok", data };
  return { status: "notFound" };
}
