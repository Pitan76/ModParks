import type { Database } from "@modparks/core/db/client";
import { collections, collectionFollows, collectionItems, posts, projects, users, userProfiles, projectTags } from "@modparks/core/db/schema";
import { eq, desc, inArray, getTableColumns, sql } from "drizzle-orm";
import { toProjectPost } from "@modparks/core/queries/postRow";
import { translatedBodyPreview, translatedTitle } from "@modparks/core/queries/translatedColumns";

/**
 * コレクションの詳細。非公開なら所有者にだけ返す。
 *
 * 以前は "use server" のファイルから export されていたため、外部から任意の
 * viewerId を渡して呼べた。所有者の ID を渡すだけで他人の非公開リストを
 * 読めてしまっていた。通常のモジュールへ移し、サーバ内部からしか呼べないようにした。
 * 呼び出し側は viewerId にセッションで確かめた ID だけを渡すこと。
 */
export async function getCollectionById(db: Database, id: string, viewerId?: string, locale?: string) {

  const collectionRow = await db.select({
    collection: collections,
    author: {
      username: userProfiles.username,
      displayName: userProfiles.displayName,
      avatarUrl: userProfiles.avatarUrl,
    }
  }).from(collections)
    .leftJoin(users, eq(collections.userId, users.id))
    .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(eq(collections.id, id))
    .get();

  if (!collectionRow || (collectionRow.collection.visibility === "private" && collectionRow.collection.userId !== viewerId)) return null;

  // Fetch the basic project info for items in this collection
  const items = await db.select({
    posts: { ...getTableColumns(posts), title: translatedTitle(locale), body: translatedBodyPreview(locale) },
    projects: projects,
    author: {
      username: userProfiles.username,
      displayName: userProfiles.displayName,
      avatarUrl: userProfiles.avatarUrl,
    },
    addedAt: collectionItems.addedAt,
  })
    .from(collectionItems)
    .innerJoin(projects, eq(collectionItems.projectId, projects.id))
    .innerJoin(posts, eq(posts.id, projects.id))
    .leftJoin(users, eq(posts.authorId, users.id))
    .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(eq(collectionItems.collectionId, id))
    .orderBy(desc(collectionItems.addedAt))
    .all();

  // ---- Gather tags for each project -------------------------------------
  // Collect all project IDs from the items we just fetched.
  const projectIds = items.map(i => i.posts.id);
  // Pull tags (projectId, tag) for those projects.
  const tagRows = await db
    .select({ projectId: projectTags.projectId, tag: projectTags.tag })
    .from(projectTags)
    .where(inArray(projectTags.projectId, projectIds))
    .all();
  // Build a map of projectId → string[]
  const tagsMap: Record<string, string[]> = {};
  tagRows.forEach(row => {
    if (!tagsMap[row.projectId]) tagsMap[row.projectId] = [];
    tagsMap[row.projectId].push(row.tag);
  });

  return {
    ...collectionRow.collection,
    author: collectionRow.author,
    // Map each item, attaching the gathered tags (or an empty array)
    // posts と projects を平坦化してから返す。ネストした形は外へ出さない
    items: items.map(item => ({
      ...toProjectPost(item),
      tags: tagsMap[item.posts.id] ?? [],
      authorUsername: item.author?.username,
      authorDisplayName: item.author?.displayName ?? item.author?.username,
      authorAvatarUrl: item.author?.avatarUrl,
      addedAt: item.addedAt,
    })),
  };
}

/** リスト詳細ページの本文。フォロワー数はビルド時の値を出し、閲覧者ごとの値はブラウザが API から取る */
export async function loadListDetail(db: Database, id: string, viewerId: string | undefined, locale: string) {
  const collection = await getCollectionById(db, id, viewerId, locale);
  if (!collection) return null;
  const followers = await db.select({ count: sql<number>`count(*)` }).from(collectionFollows).where(eq(collectionFollows.collectionId, collection.id)).get();
  return { collection, followersCount: followers?.count || 0 };
}

export type ListDetailData = NonNullable<Awaited<ReturnType<typeof loadListDetail>>>;
export type ListDetailResult = { status: "ok"; data: ListDetailData } | { status: "notFound" };

/**
 * HTML の無いリストのページ（非公開・ビルド後の新規）をブラウザで出すための本文。
 * 非公開は所有者にだけ返す（getCollectionById が判定する）。
 */
export async function listDetailPage(db: Database, id: string, userId: string | null, locale: string): Promise<ListDetailResult> {
  const data = await loadListDetail(db, id, userId ?? undefined, locale);
  return data ? { status: "ok", data } : { status: "notFound" };
}

/** ビルド時に、HTML を作らず空の画面にするリスト（非公開）かを見分ける。無ければ null */
export async function getCollectionVisibility(db: Database, id: string) {
  const row = await db.select({ visibility: collections.visibility }).from(collections).where(eq(collections.id, id)).get();
  return row?.visibility ?? null;
}
