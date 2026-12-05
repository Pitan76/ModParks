import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { userSettings } from "@modparks/core/db/schema";

/**
 * クリエイター還元への参加・辞退。辞退しているユーザーは月次計算で配分対象から外れる。
 */
export async function setCreatorRewardOptIn(db: Database, userId: string, optIn: boolean): Promise<{ success: true }> {
  // 設定行はユーザー作成時に必ず作られるとは限らないため、無ければ作る
  await db.insert(userSettings)
    .values({ userId, creatorRewardOptIn: optIn })
    .onConflictDoUpdate({ target: userSettings.userId, set: { creatorRewardOptIn: optIn } })
    .run();

  return { success: true };
}

/** 設定行が無ければ未参加として扱う */
export async function getCreatorRewardOptIn(db: Database, userId: string): Promise<boolean> {
  const row = await db.select({ optIn: userSettings.creatorRewardOptIn }).from(userSettings).where(eq(userSettings.userId, userId)).get();

  return row?.optIn ?? false;
}
