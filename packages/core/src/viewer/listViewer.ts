import { and, eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { collectionFollows, collections } from "@modparks/core/db/schema";
import { ANONYMOUS_LIST_VIEWER, type ListViewer } from "./types";

/** リストが無ければ null */
export async function getListViewer(db: Database, listId: string, userId: string | null): Promise<ListViewer | null> {
  const list = await db.select({ userId: collections.userId }).from(collections).where(eq(collections.id, listId)).get();
  if (!list) return null;
  if (!userId) return ANONYMOUS_LIST_VIEWER;
  const follow = await db.select({ id: collectionFollows.collectionId }).from(collectionFollows)
    .where(and(eq(collectionFollows.userId, userId), eq(collectionFollows.collectionId, listId))).get();
  return { userId, isOwner: list.userId === userId, isFollowing: !!follow };
}
