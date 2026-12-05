"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { isAdminSession } from "@/lib/auth/roles";
import { getServerErrors } from "@/lib/i18n/serverErrors";
import * as core from "@modparks/core/projects/batchMcVersion";

/**
 * MC バージョンの一括変更の Server Action。本体は core/projects/batchMcVersion.ts にあり、
 * 画面は modparks-api の /api/app/projects/batch/mc-versions から同じ本体を呼んでいる。
 */
export type { BatchMcVersionResult } from "@modparks/core/projects/batchMcVersion";

export async function batchModifyProjectMcVersions(
  projectIds: string[],
  operation: "add" | "remove" | "set",
  mcVersions: string[],
  targetVersions: "all" | "latest",
  platforms: { modparks: boolean; modrinth: boolean },
  targetLoaders: string[] = []
) {
  const { db, session } = await getAuthenticatedDb();
  const viewer = { userId: session.user.id, isAdmin: isAdminSession(session) };
  const result = await core.batchModifyProjectMcVersions(db, await getServerErrors(), viewer, projectIds, operation, mcVersions, targetVersions, platforms, targetLoaders);
  revalidatePath("/projects/manage");

  return result;
}
