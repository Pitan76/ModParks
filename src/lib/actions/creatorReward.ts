import { getDatabase } from "@/lib/db";
import * as core from "@modparks/core/settings/creatorReward";

/**
 * 設定画面の描画時に読むクリエイター還元の参加状態。変更は modparks-api の /api/app/settings/creator-reward が担う。
 * 設定行が無ければ未参加として扱う。
 */
export async function getCreatorRewardOptIn(userId: string): Promise<boolean> {
  return core.getCreatorRewardOptIn(await getDatabase(), userId);
}
