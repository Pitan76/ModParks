"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { isAdminSession } from "@/lib/auth/roles";
import { getServerErrors } from "@/lib/i18n/serverErrors";
import * as core from "@modparks/core/projects/batch";

/**
 * 設定の一括変更の Server Action。本体は core/projects/batch.ts にあり、
 * 画面は modparks-api の /api/app/projects/batch/settings から同じ本体を呼んでいる。
 */
export type { BatchProjectSettingsUpdates } from "@modparks/core/projects/batch";

export async function batchUpdateProjectSettings(projectIds: string[], updates: core.BatchProjectSettingsUpdates) {
  const { db, session } = await getAuthenticatedDb();
  const viewer = { userId: session.user.id, isAdmin: isAdminSession(session) };
  const result = await core.batchUpdateProjectSettings(db, await getServerErrors(), viewer, projectIds, updates);
  revalidatePath("/projects/manage");

  return result;
}
