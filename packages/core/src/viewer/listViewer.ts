import { and, eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { collectionFollows, collections } from "@modparks/core/db/schema";
import { ANONYMOUS_LIST_VIEWER, type ListViewer } from "./types";

/** 無いリストと、所有者以外から見た非公開のリストは null（書き出した HTML をブラウザが隠す） */
export async function getListViewer(db: Database, listId: string, userId: string | null): Promise<ListViewer | null> {
  const list = await db.select({ userId: collections.userId, visibility: collections.visibility, updatedAt: collections.updatedAt })
    .from(collections).where(eq(collections.id, listId)).get();
  if (!list) return null;
  const isOwner = list.userId === userId;
  if (list.visibility === "private" && !isOwner) return null;
  const updatedAt = list.updatedAt.getTime();
  if (!userId) return { ...ANONYMOUS_LIST_VIEWER, updatedAt };
  const follow = await db.select({ id: collectionFollows.collectionId }).from(collectionFollows)
    .where(and(eq(collectionFollows.userId, userId), eq(collectionFollows.collectionId, listId))).get();
  return { userId, isOwner, isFollowing: !!follow, updatedAt };
}
