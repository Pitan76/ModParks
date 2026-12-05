"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import * as core from "@modparks/core/settings/creatorReward";

/**
 * クリエイター還元の Server Action。本体は core/settings/creatorReward.ts にあり、
 * 画面は modparks-api の /api/app/settings/creator-reward から同じ本体を呼んでいる。
 */

export async function setCreatorRewardOptIn(optIn: boolean): Promise<{ success: true } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "unauthorized" };

  const result = await core.setCreatorRewardOptIn(await getDatabase(), session.user.id, optIn);
  revalidatePath("/settings/rewards");
  return result;
}

/** 現在の参加状態を返す。設定行が無ければ未参加として扱う */
export async function getCreatorRewardOptIn(userId: string): Promise<boolean> {
  return core.getCreatorRewardOptIn(await getDatabase(), userId);
}
