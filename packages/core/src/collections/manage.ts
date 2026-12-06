import { and, eq, inArray } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import type { Database } from "@modparks/core/db/client";
import { collections, collectionItems, posts } from "@modparks/core/db/schema";
import { recordDeletion, buildRecordKey } from "@modparks/core/backup/tombstone";
import { chunkRows } from "@modparks/core/db/chunkRows";
import { notifyToUser, resolveActor, type UserNotifyContext } from "@modparks/core/notifications/dispatch";

/**
 * コレクション（リスト）の作成・編集・削除と項目の出し入れ。
 * Next の Server Action と modparks-api の両方から呼ぶ。戻り値と例外は移設前の Server Action と同じ。
 */
export type CollectionVisibility = "public" | "unlisted" | "private";

const VISIBILITIES: readonly string[] = ["public", "unlisted", "private"];

/** API の入口から来る値は型を信用できないため、保存前に確かめる */
export function isCollectionVisibility(value: unknown): value is CollectionVisibility {
  return typeof value === "string" && VISIBILITIES.includes(value);
}

/** 本人のコレクションでなければ、存在を明かさないよう同じ例外にする */
async function loadOwnCollection(db: Database, userId: string, id: string) {
  const collection = await db.select().from(collections).where(and(eq(collections.id, id), eq(collections.userId, userId))).get();
  if (!collection) throw new Error("Forbidden or Not Found");

  return collection;
}

export async function createCollection(db: Database, userId: string, name: string, description: string | null, visibility: CollectionVisibility) {
  const id = createId();
  await db.insert(collections).values({ id, userId, name, description, visibility });

  return { success: true, id };
}

export async function updateCollection(db: Database, userId: string, id: string, name: string, description: string | null, visibility: CollectionVisibility) {
  await loadOwnCollection(db, userId, id);
  await db.update(collections).set({ name, description, visibility, updatedAt: new Date() }).where(eq(collections.id, id));

  return { success: true };
}

export async function deleteCollection(db: Database, userId: string, id: string) {
  await loadOwnCollection(db, userId, id);
  await db.delete(collections).where(eq(collections.id, id));
  await recordDeletion(db, "collections", id);

  return { success: true };
}

/** 追加されたプロジェクトの作者へ知らせる */
async function notifyListAdd(notify: UserNotifyContext, userId: string, collectionName: string, projectIds: string[]) {
  const added = await notify.db
    .select({ slug: posts.slug, title: posts.title, authorId: posts.authorId })
    .from(posts)
    .where(inArray(posts.id, projectIds))
    .all();
  if (added.length === 0) return;

  const actor = await resolveActor(notify.db, userId);
  for (const project of added) {
    await notifyToUser(notify, project.authorId, userId, "list_add", { kind: "project", slug: project.slug, title: project.title, collectionName, ...actor });
  }
}

/** 項目の増減でもリストの更新日時を進める。書き出した HTML の古さの判定（ListViewer.updatedAt）と再ビルドの判定に使う */
const touchCollection = (db: Database, collectionId: string) =>
  db.update(collections).set({ updatedAt: new Date() }).where(eq(collections.id, collectionId));

export async function toggleProjectInCollection(notify: UserNotifyContext, userId: string, collectionId: string, projectId: string) {
  const { db } = notify;
  const collection = await loadOwnCollection(db, userId, collectionId);
  const where = and(eq(collectionItems.collectionId, collectionId), eq(collectionItems.projectId, projectId));

  const existing = await db.select().from(collectionItems).where(where).get();
  if (existing) {
    await db.delete(collectionItems).where(where);
    await recordDeletion(db, "collection_items", buildRecordKey(collectionId, projectId));
    await touchCollection(db, collectionId);
    return { success: true, added: false };
  }

  await db.insert(collectionItems).values({ collectionId, projectId });
  await touchCollection(db, collectionId);
  await notifyListAdd(notify, userId, collection.name, [projectId]);
  return { success: true, added: true };
}

/**
 * 複数プロジェクトをまとめて追加する（カートからの一括保存用）。
 * トグルと違い、既に入っているものはそのまま残す。
 * @returns 実際に追加された件数
 */
export async function addProjectsToCollection(notify: UserNotifyContext, userId: string, collectionId: string, projectIds: string[]) {
  const { db } = notify;
  const collection = await loadOwnCollection(db, userId, collectionId);
  const uniqueIds = [...new Set(projectIds)];
  if (uniqueIds.length === 0) return { success: true, added: 0 };

  const existing = await db.select({ projectId: collectionItems.projectId }).from(collectionItems)
    .where(and(eq(collectionItems.collectionId, collectionId), inArray(collectionItems.projectId, uniqueIds))).all();
  const existingSet = new Set(existing.map((e: { projectId: string }) => e.projectId));
  const fresh = uniqueIds.filter((id) => !existingSet.has(id));
  if (fresh.length === 0) return { success: true, added: 0 };

  for (const chunk of chunkRows(fresh, 2)) await db.insert(collectionItems).values(chunk.map((projectId) => ({ collectionId, projectId })));
  await touchCollection(db, collectionId);
  await notifyListAdd(notify, userId, collection.name, fresh);

  return { success: true, added: fresh.length };
}
