"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import * as core from "@modparks/core/settings/curseforgeVerify";

/**
 * CurseForge 所有確認の Server Action。本体は core/settings/curseforgeVerify.ts にあり、
 * 画面は modparks-api の /api/app/curseforge-verification から同じ本体を呼んでいる。
 */
export type { CfVerifyResult } from "@modparks/core/settings/curseforgeVerify";

export async function startCfVerification(projectId: string) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.startCfVerification(db, userId, projectId);
  revalidatePath("/settings");

  return result;
}

export async function confirmCfVerification() {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.confirmCfVerification(db, userId);
  revalidatePath("/settings");

  return result;
}
