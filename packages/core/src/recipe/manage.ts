import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { projects, projectHiddenRecipes, projectRecipeNames } from "@modparks/core/db/schema";
import { D1_MAX_BOUND_PARAMS } from "@modparks/core/db/chunkRows";
import { findProjectPostBySlug } from "@modparks/core/queries/post";
import { canEditProject } from "@modparks/core/projects/access";
import { normalizeRecipeSettings, type RecipeSettings } from "@modparks/core/recipe/settings";
import { getHiddenRecipeIds } from "@modparks/core/recipe/hiddenRecipes";
import { getCustomRecipeNames } from "@modparks/core/recipe/customNames";
import { fetchRecipeLists, toRecipeItems } from "@modparks/core/recipe/list";

/**
 * プロジェクトのレシピ表示設定。Next の Server Action と modparks-api の両方から呼ぶ。
 *
 * レシピの実体はレシピ CDN（mp-recipe）が jar 由来で持つため、ここでは「出さない」判断と
 * 表示名の上書きだけを保存する。jar を入れ直しても設定が消えないのはこのため。
 * 戻り値は移設前の Server Action と同じ形（失敗は { error }）。
 */

/**
 * 1 文に載せるレシピ ID の数。D1 は 1 クエリあたりのバインド変数が 100 個までなので、
 * INSERT は 1 行 3 個（project_id・recipe_id・hidden_by）、DELETE は project_id と IN の中身で数える。
 */
const INSERT_CHUNK_SIZE = Math.floor(D1_MAX_BOUND_PARAMS / 3);
const DELETE_CHUNK_SIZE = D1_MAX_BOUND_PARAMS - 1;

type Project = NonNullable<Awaited<ReturnType<typeof findProjectPostBySlug>>>;

/** 編集権限のあるプロジェクトを取る。文言は移設前に投げていた例外のものと同じ */
async function authorize(db: Database, userId: string, slug: string): Promise<Project | { error: string }> {
  const project = await findProjectPostBySlug(db, slug);
  if (!project) return { error: "Project not found" };
  if (!(await canEditProject(db, project, userId))) return { error: "Forbidden" };

  return project;
}

async function setHiddenChunk(db: Database, userId: string, projectId: string, chunk: string[], hidden: boolean) {
  if (hidden) {
    await db.insert(projectHiddenRecipes).values(chunk.map((recipeId) => ({ projectId, recipeId, hiddenBy: userId }))).onConflictDoNothing().run();
    return;
  }
  await db.delete(projectHiddenRecipes).where(and(eq(projectHiddenRecipes.projectId, projectId), inArray(projectHiddenRecipes.recipeId, chunk))).run();
}

/** 複数のレシピの表示・非表示をまとめて切り替える（1 件ずつでは「すべて非表示」が現実的でないため） */
export async function setRecipesHidden(db: Database, userId: string, slug: string, recipeIds: string[], hidden: boolean) {
  if (recipeIds.length === 0) return { success: true, hidden };
  const project = await authorize(db, userId, slug);
  if ("error" in project) return project;

  const chunkSize = hidden ? INSERT_CHUNK_SIZE : DELETE_CHUNK_SIZE;
  for (let i = 0; i < recipeIds.length; i += chunkSize) await setHiddenChunk(db, userId, project.id, recipeIds.slice(i, i + chunkSize), hidden);

  return { success: true, hidden };
}

/** @param recipeId 完全修飾レシピ ID（例 "mymod:widget"） */
export async function setRecipeHidden(db: Database, userId: string, slug: string, recipeId: string, hidden: boolean) {
  if (!recipeId) return { error: "Recipe id is required" };

  return setRecipesHidden(db, userId, slug, [recipeId], hidden);
}

export async function getHiddenRecipeIdList(db: Database, projectId: string) {
  return { success: true, hiddenIds: Array.from(await getHiddenRecipeIds(db, projectId)) };
}

/**
 * プロジェクトのレシピ一覧を CDN から取り、表示名の上書きを重ねる（ブラウザから CDN を直接読むと CORS で弾かれるため）。
 * @param cdnUrl レシピ CDN の URL（NEXT_PUBLIC_RECIPE_CDN_URL）
 */
export async function getProjectRecipes(db: Database, userId: string, cdnUrl: string, recipeNamespaces: string[] | null | undefined, slug: string, locale: string) {
  const project = await authorize(db, userId, slug);
  if ("error" in project) return project;

  const nsList = recipeNamespaces && recipeNamespaces.length > 0 ? recipeNamespaces : [slug];
  let lists: Awaited<ReturnType<typeof fetchRecipeLists>>;
  // 外部（レシピ CDN）との通信の失敗を、画面に出せる結果へ変える
  try {
    lists = await fetchRecipeLists(cdnUrl, nsList, locale);
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Failed to fetch recipes" };
  }

  const customNames = await getCustomRecipeNames(db, project.id);
  const recipes = toRecipeItems(cdnUrl, lists, project.recipeSettings).map((r) => ({ ...r, originalName: r.name, name: customNames.get(r.id) || r.name }));
  return { success: true, recipes };
}

/** 表示名を上書きする。空ならば上書きを消す */
export async function setRecipeCustomName(db: Database, userId: string, slug: string, recipeId: string, customName: string) {
  if (!recipeId) return { error: "Recipe id is required" };
  const project = await authorize(db, userId, slug);
  if ("error" in project) return project;

  const trimmed = customName.trim();
  const where = and(eq(projectRecipeNames.projectId, project.id), eq(projectRecipeNames.recipeId, recipeId));
  if (!trimmed) {
    await db.delete(projectRecipeNames).where(where).run();
    return { success: true, customName: null };
  }

  const values = { customName: trimmed, updatedBy: userId, updatedAt: new Date() };
  await db.insert(projectRecipeNames).values({ projectId: project.id, recipeId, ...values })
    .onConflictDoUpdate({ target: [projectRecipeNames.projectId, projectRecipeNames.recipeId], set: values }).run();
  return { success: true, customName: trimmed };
}

/**
 * レシピ画像の見せ方を保存する。tagNs は CDN で描くアイテムを、crop は表示側の CSS を変えるが、保存時は区別しない。
 */
export async function setRecipeSettings(db: Database, userId: string, slug: string, settings: RecipeSettings) {
  const project = await authorize(db, userId, slug);
  if ("error" in project) return project;

  const normalized = normalizeRecipeSettings(settings);
  await db.update(projects).set({ recipeSettings: normalized }).where(eq(projects.id, project.id)).run();
  return { success: true, settings: normalized };
}
