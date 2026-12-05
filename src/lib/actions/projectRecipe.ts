"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { getDatabase } from "@/lib/db";
import * as core from "@modparks/core/recipe/manage";
import type { RecipeSettings } from "@modparks/core/recipe/settings";

/**
 * レシピ表示設定の Server Action。本体は core/recipe/manage.ts にあり、
 * 画面は modparks-api の /api/app/projects/:slug/recipes/* から同じ本体を呼んでいる。
 */

/** 成功したときだけプロジェクトページを取り直させる */
function revalidateOnSuccess<T extends object>(slug: string, result: T): T {
  if ("success" in result) revalidatePath(`/projects/${slug}`);

  return result;
}

export async function setRecipeHiddenAction(slug: string, recipeId: string, hidden: boolean) {
  const { db, userId } = await getAuthenticatedDb();

  return revalidateOnSuccess(slug, await core.setRecipeHidden(db, userId, slug, recipeId, hidden));
}

export async function setRecipesHiddenAction(slug: string, recipeIds: string[], hidden: boolean) {
  const { db, userId } = await getAuthenticatedDb();

  return revalidateOnSuccess(slug, await core.setRecipesHidden(db, userId, slug, recipeIds, hidden));
}

export async function getHiddenRecipeIdsAction(projectId: string) {
  return core.getHiddenRecipeIdList(await getDatabase(), projectId);
}

export async function getProjectRecipesAction(recipeNamespaces: string[] | null | undefined, projectSlug: string, locale: string) {
  const { db, userId } = await getAuthenticatedDb();

  return core.getProjectRecipes(db, userId, process.env.NEXT_PUBLIC_RECIPE_CDN_URL!, recipeNamespaces, projectSlug, locale);
}

export async function setRecipeCustomNameAction(slug: string, recipeId: string, customName: string) {
  const { db, userId } = await getAuthenticatedDb();

  return revalidateOnSuccess(slug, await core.setRecipeCustomName(db, userId, slug, recipeId, customName));
}

export async function setRecipeSettingsAction(slug: string, settings: RecipeSettings) {
  const { db, userId } = await getAuthenticatedDb();

  return revalidateOnSuccess(slug, await core.setRecipeSettings(db, userId, slug, settings));
}
