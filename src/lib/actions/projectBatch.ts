"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { isAdminSession } from "@/lib/auth/roles";
import * as core from "@modparks/core/projects/batch";

/**
 * プロジェクトの一括操作の Server Action。本体は core/projects/batch.ts にあり、
 * 画面は modparks-api の /api/app/projects/batch/* から同じ本体を呼んでいる。
 */

async function viewerDb() {
  const { db, session } = await getAuthenticatedDb();

  return { db, viewer: { userId: session.user.id, isAdmin: isAdminSession(session) } };
}

function revalidateLists() {
  revalidatePath("/projects");
  revalidatePath("/projects/manage");
}

export const batchUpdateProjectStatus = async (projectIds: string[], status: core.BatchVisibility) => {
  const { db, viewer } = await viewerDb();
  const result = await core.batchUpdateProjectStatus(db, viewer, projectIds, status);
  revalidateLists();

  return result;
};

export const batchDeleteProjects = async (projectIds: string[]) => {
  const { db, viewer } = await viewerDb();
  const result = await core.batchDeleteProjects(db, viewer, projectIds);
  revalidateLists();

  return result;
};
