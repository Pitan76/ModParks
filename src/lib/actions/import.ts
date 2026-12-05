"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { getServerErrors } from "@/lib/i18n/serverErrors";
import * as sources from "@modparks/core/import/sources";
import * as run from "@modparks/core/import/run";

/**
 * 一括インポートの Server Action。本体は core/import にあり、
 * 画面は modparks-api の /api/app/import/* から同じ本体を呼んでいる。
 */
export type { ImportedProject, FetchProjectsResult } from "@modparks/core/import/sources";

async function deps(): Promise<{ deps: sources.ImportDeps; userId: string }> {
  const { db, userId } = await getAuthenticatedDb();

  return { deps: { db, t: await getServerErrors() }, userId };
}

export async function fetchModrinthProjects() {
  const { deps: d, userId } = await deps();

  return sources.fetchModrinthProjects(d, userId);
}

export async function fetchCurseForgeProjects() {
  const { deps: d, userId } = await deps();

  return sources.fetchCurseForgeProjects(d, userId);
}

export async function importProjects(selected: sources.ImportedProject[], source: run.ImportSource, addExternalLink = true) {
  const { deps: d, userId } = await deps();
  const result = await run.importProjects(d, userId, selected, source, addExternalLink);
  revalidatePath("/projects");

  return result;
}
