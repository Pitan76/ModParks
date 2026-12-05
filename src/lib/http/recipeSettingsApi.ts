import type * as recipes from "@modparks/core/recipe/manage";
import type { RecipeSettings } from "@modparks/core/recipe/settings";
import { getAppJson, sendAppAction, type LooseUnion } from "@/lib/http/appApi";

/**
 * レシピ表示設定のブラウザ側。modparks-api の /api/app/projects/:slug/recipes/* を呼ぶ。
 * 以前の Server Action（lib/actions/projectRecipe.ts）と同じ名前・引数・戻り値にしてある。
 */
type Result<F extends (...args: never[]) => unknown> = LooseUnion<Awaited<ReturnType<F>>>;

const base = (slug: string) => `/api/app/projects/${encodeURIComponent(slug)}/recipes`;

export const setRecipesHiddenAction = (slug: string, recipeIds: string[], hidden: boolean) =>
  sendAppAction<Result<typeof recipes.setRecipesHidden>>(`${base(slug)}/hidden`, "POST", { recipeIds, hidden });

export const setRecipeHiddenAction = (slug: string, recipeId: string, hidden: boolean) =>
  setRecipesHiddenAction(slug, [recipeId], hidden);

export const getHiddenRecipeIdsAction = (projectId: string) =>
  getAppJson<LooseUnion<Awaited<ReturnType<typeof recipes.getHiddenRecipeIdList>> | { error: string }>>(`/api/app/projects/${encodeURIComponent(projectId)}/hidden-recipes`);

export const getProjectRecipesAction = (recipeNamespaces: string[] | null | undefined, projectSlug: string, locale: string) =>
  sendAppAction<Result<typeof recipes.getProjectRecipes>>(`${base(projectSlug)}/list`, "POST", { recipeNamespaces, locale });

export const setRecipeCustomNameAction = (slug: string, recipeId: string, customName: string) =>
  sendAppAction<Result<typeof recipes.setRecipeCustomName>>(`${base(slug)}/name`, "PATCH", { recipeId, customName });

export const setRecipeSettingsAction = (slug: string, settings: RecipeSettings) =>
  sendAppAction<Result<typeof recipes.setRecipeSettings>>(`${base(slug)}/settings`, "PATCH", { settings });
