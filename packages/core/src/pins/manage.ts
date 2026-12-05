import { and, eq, sql } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { profilePins, userSettings } from "@modparks/core/db/schema";
import { recordDeletion } from "@modparks/core/backup/tombstone";
import { MAX_PINS, type PinItemType, type PinRef } from "@modparks/core/pins/types";

/**
 * プロフィールのピン留めと表示設定。Next の Server Action と modparks-api の両方から呼ぶ。
 */

/** 本人のピン留め一覧を表示順で返す */
export async function listPins(db: Database, userId: string): Promise<PinRef[]> {
  const rows = await db
    .select({ itemType: profilePins.itemType, itemId: profilePins.itemId })
    .from(profilePins)
    .where(eq(profilePins.userId, userId))
    .orderBy(profilePins.sortOrder)
    .all();

  return rows as PinRef[];
}

/**
 * ピン留めを切り替える。上限（MAX_PINS）を超える追加は行わず error: "limit" を返す。
 */
export async function togglePin(db: Database, userId: string, itemType: PinItemType, itemId: string): Promise<{ pinned: boolean } | { error: "limit" }> {
  const where = and(eq(profilePins.userId, userId), eq(profilePins.itemType, itemType), eq(profilePins.itemId, itemId));
  const existing = await db.select().from(profilePins).where(where).get();
  if (existing) {
    await db.delete(profilePins).where(where);
    await recordDeletion(db, "profile_pins", `${userId}:${itemType}:${itemId}`);
    return { pinned: false };
  }

  const countRow = await db
    .select({ count: sql<number>`count(*)`, maxOrder: sql<number>`coalesce(max(${profilePins.sortOrder}), -1)` })
    .from(profilePins)
    .where(eq(profilePins.userId, userId))
    .get();
  if ((countRow?.count ?? 0) >= MAX_PINS) return { error: "limit" };

  await db.insert(profilePins).values({ userId, itemType, itemId, sortOrder: (countRow?.maxOrder ?? -1) + 1 });
  return { pinned: true };
}

/** プロフィール上での投稿アイデア表示 ON/OFF を切り替える */
export async function setShowIdeasOnProfile(db: Database, userId: string, show: boolean): Promise<{ success: true }> {
  const settings = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).get();
  const custom = { ...((settings?.custom as Record<string, unknown>) || {}), showIdeasOnProfile: show };
  await db.update(userSettings).set({ custom }).where(eq(userSettings.userId, userId));

  return { success: true };
}
