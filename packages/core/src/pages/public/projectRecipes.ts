import type { Database } from "@modparks/core/db/client";
import { getProjectBySlug } from "@modparks/core/queries/projectQuery";
import { canEditProject } from "@modparks/core/projects/access";
import { getCustomRecipeNames } from "@modparks/core/recipe/customNames";
import { getHiddenRecipeIds } from "@modparks/core/recipe/hiddenRecipes";
import { fetchRecipeLists, toRecipeItems } from "@modparks/core/recipe/list";
import { normalizeCrop } from "@modparks/core/recipe/settings";
import { isListedVisibility } from "./projectDetail";

export type PublicRecipe = { id: string; title: string; url: string; fallbackUrl: string };

export type ProjectRecipesData = {
  recipes: PublicRecipe[];
  crop: number;
  /** レシピ CDN の検索ページ（このプロジェクトのネームスペースで絞った状態） */
  openUrl: string;
};

export type ProjectRecipesResult =
  | { status: "ok"; data: ProjectRecipesData }
  | { status: "unavailable" }
  | { status: "notFound" };

/**
 * プロジェクト詳細のレシピ一覧。
 * レシピ CDN は GitHub Actions からの取得を 403 で拒み、アップロードのたびに中身も変わるため、
 * HTML に焼き込まず、タブを開いたブラウザが API から取る。
 */
export async function projectRecipesPage(db: Database, cdnUrl: string, slug: string, locale: string, userId: string | null): Promise<ProjectRecipesResult> {
  const project = await getProjectBySlug(db, slug);
  if (!project || project.redirectSlug || !project.recipesEnabled) return { status: "notFound" };
  if (!isListedVisibility(project.visibility) && !(userId && await canEditProject(db, project, userId))) return { status: "notFound" };

  const namespaces = project.recipeNamespaces?.length ? project.recipeNamespaces : [project.slug];
  const [lists, hiddenIds, customNames] = await Promise.all([
    fetchRecipeLists(cdnUrl, namespaces, locale),
    getHiddenRecipeIds(db, project.id),
    getCustomRecipeNames(db, project.id),
  ]);
  // レシピが 0 件でも索引自体は返るため、1 つも取れないのは取得の失敗を意味する
  if (lists.length === 0) return { status: "unavailable" };

  const recipes = toRecipeItems(cdnUrl, lists, project.recipeSettings)
    .filter((r) => !hiddenIds.has(r.id))
    .map(({ id, name, url, fallbackUrl }) => ({ id, title: customNames.get(id) || name, url, fallbackUrl }));
  const openUrl = `${cdnUrl}/?ns=${encodeURIComponent(lists[0].namespace)}&lang=${encodeURIComponent(locale)}`;
  return { status: "ok", data: { recipes, crop: normalizeCrop(project.recipeSettings?.crop), openUrl } };
}
