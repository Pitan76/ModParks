import { and, eq, getTableColumns, inArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Database } from "@modparks/core/db/client";
import { posts, projects, projectTags, userProfiles, users } from "@modparks/core/db/schema";
import { buildProjectSearchConditions, resolveProjectOrderBy } from "@modparks/core/queries/projectSearch";
import { listPublicProjectVersions } from "@modparks/core/queries/versionList";
import { mapProjectRow } from "@modparks/core/queries/projectRow";
import { toProjectPost } from "@modparks/core/queries/postRow";
import { translatedBodyPreview, translatedTitle } from "@modparks/core/queries/translatedColumns";

export type GetProjectsParams = {
  q?: string;
  types?: string[];
  authorId?: string;
  authorUsername?: string;
  limit?: number;
  offset?: number;
  sort?: "downloads" | "newest" | "updated";
  loaders?: string[];
  mcVersions?: string[];
  tags?: string[];
  licenses?: string[];
  searchMode?: "AND" | "OR";
  includeDesc?: boolean;
  includeTags?: boolean;
  includeAuthor?: boolean;
  includeExtDl?: boolean;
  /** 表示ロケール。指定すると一覧のタイトル・本文が訳文になる */
  locale?: string;
};

/** 一覧では本文全体を運ばず先頭のみ返す。projects.id は posts.id と同じ値なので、後勝ちで上書きされても問題ない */
function listColumns(locale?: string) {
  const { body: _body, ...restPosts } = getTableColumns(posts);
  return {
    project: {
      ...restPosts,
      ...getTableColumns(projects),
      title: translatedTitle(locale),
      body: translatedBodyPreview(locale),
      tagsJson: sql<string>`(SELECT json_group_array(tag) FROM project_tags WHERE project_id = posts.id)`,
      latestVersionNumber: sql<string | null>`(SELECT version_number FROM versions WHERE project_id = posts.id AND archived_at IS NULL ORDER BY created_at DESC LIMIT 1)`,
    },
    author: { username: userProfiles.username, displayName: userProfiles.displayName, avatarUrl: userProfiles.avatarUrl },
  };
}

function selectProjectList(db: Database, locale: string | undefined, where: SQL | undefined) {
  return db.select(listColumns(locale))
    .from(posts)
    .innerJoin(projects, eq(projects.id, posts.id))
    .leftJoin(users, eq(posts.authorId, users.id))
    .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(where);
}

/** プロジェクト一覧。ページ送り・検索・ローダーや MC バージョンでの絞り込みに対応する */
export async function getProjects(db: Database, params: GetProjectsParams) {
  const { limit = 20, offset = 0, sort = "updated", includeExtDl = false, locale } = params;
  const conditions = buildProjectSearchConditions(params);
  const rows = await selectProjectList(db, locale, conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(resolveProjectOrderBy(sort, includeExtDl))
    .limit(limit)
    .offset(offset)
    .all();
  return rows.map(mapProjectRow);
}

/** getProjects と同じ検索条件での該当件数 */
export async function getProjectCount(db: Database, params: GetProjectsParams) {
  const conditions = buildProjectSearchConditions(params);
  const countResult = await db
    .select({ count: sql<number>`count(*)` })
    .from(posts)
    .innerJoin(projects, eq(projects.id, posts.id))
    .leftJoin(users, eq(posts.authorId, users.id))
    .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .get();
  return countResult?.count || 0;
}

/** 総件数の COUNT が追加で走るため、ページ送りが要る場合だけ使う */
export async function getProjectsWithCount(db: Database, params: GetProjectsParams) {
  const [data, totalCount] = await Promise.all([getProjects(db, params), getProjectCount(db, params)]);
  return { data, totalCount };
}

/** slug または以前の slug から、作者・タグ・全公開バージョンを含む詳細を引く */
export async function getProjectBySlug(db: Database, slug: string) {
  // 元になった Idea のタイトルも posts にあるため、posts をもう一度別名で join する
  const sourceIdeaPost = alias(posts, "source_idea_post");
  const row = await db
    .select({
      posts, projects,
      author: { username: userProfiles.username, displayName: userProfiles.displayName, avatarUrl: userProfiles.avatarUrl },
      sourceIdeaTitle: sourceIdeaPost.title,
    })
    .from(posts)
    .innerJoin(projects, eq(projects.id, posts.id))
    .leftJoin(users, eq(posts.authorId, users.id))
    .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
    .leftJoin(sourceIdeaPost, eq(projects.sourceIdeaId, sourceIdeaPost.id))
    .where(and(eq(posts.kind, "project"), or(eq(posts.slug, slug), eq(posts.previousSlug, slug))))
    .get();
  if (!row) return null;

  const project = toProjectPost(row);
  // 以前は 20 件で打ち切っていたため古いバージョンへたどり着けなかった。ページ送りは画面側で行うので全件返す
  const [tagsRows, versionsRows] = await Promise.all([
    db.select().from(projectTags).where(eq(projectTags.projectId, project.id)).all(),
    listPublicProjectVersions(db, project.id),
  ]);
  return {
    ...project,
    author: row.author,
    sourceIdeaTitle: row.sourceIdeaTitle,
    tags: tagsRows.map((t) => t.tag),
    versions: versionsRows,
    redirectSlug: project.slug !== slug ? project.slug : undefined,
  };
}

/** 公開プロジェクトの総数と、ダウンロード数の内訳（内製・外部） */
export async function getUserProjectStats(db: Database, authorId: string) {
  const result = await db
    .select({
      totalProjects: sql<number>`count(*)`,
      nativeDownloads: sql<number>`sum(${projects.downloads})`,
      totalDownloads: sql<number>`sum(${projects.totalDownloads})`,
      modrinthDownloads: sql<number>`sum(COALESCE(json_extract(${projects.externalDownloads}, '$.modrinth'), 0))`,
      curseforgeDownloads: sql<number>`sum(COALESCE(json_extract(${projects.externalDownloads}, '$.curseforge'), 0))`,
    })
    .from(posts)
    .innerJoin(projects, eq(projects.id, posts.id))
    .where(and(eq(posts.authorId, authorId), eq(posts.visibility, "public")))
    .get();
  return {
    totalProjects: result?.totalProjects || 0,
    totalDownloads: result?.totalDownloads || 0,
    nativeDownloads: result?.nativeDownloads || 0,
    modrinthDownloads: result?.modrinthDownloads || 0,
    curseforgeDownloads: result?.curseforgeDownloads || 0,
  };
}

export async function getProjectsByIds(db: Database, ids: string[], locale?: string) {
  if (ids.length === 0) return [];
  const rows = await selectProjectList(db, locale, inArray(posts.id, ids)).all();
  return rows.map(mapProjectRow);
}
