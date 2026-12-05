import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import * as recipes from "@modparks/core/recipe/manage";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { respond } from "../appContext";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * プロジェクトのレシピ表示設定（/api/app/projects/:slug/recipes/*）。以前は Server Action だった。
 * レシピ一覧の取得は CDN の失敗を結果（422）として返すため POST にしている。
 */

/** 入口なので、壊れた本文は 500 にせず空として扱う */
const readJson = (c: Ctx) => c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));

const text = (value: unknown) => (typeof value === "string" ? value : "");
const stringList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

/** 本人を確かめ、db・本人・スラッグ・本文を返す。取れなければそのまま返せる応答 */
async function begin(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return { db: auth.db, userId: auth.userId, slug: c.req.param("slug")!, body: await readJson(c) };
}

/** POST /api/app/projects/:slug/recipes/hidden — 本文は { recipeIds, hidden } */
async function postHidden(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;

  return respond(c, await recipes.setRecipesHidden(s.db, s.userId, s.slug, stringList(s.body.recipeIds), s.body.hidden === true));
}

/** POST /api/app/projects/:slug/recipes/list — 本文は { recipeNamespaces, locale } */
async function postList(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;
  const namespaces = Array.isArray(s.body.recipeNamespaces) ? stringList(s.body.recipeNamespaces) : null;

  return respond(c, await recipes.getProjectRecipes(s.db, s.userId, c.env.NEXT_PUBLIC_RECIPE_CDN_URL, namespaces, s.slug, text(s.body.locale)));
}

/** PATCH /api/app/projects/:slug/recipes/name — 本文は { recipeId, customName } */
async function patchName(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;

  return respond(c, await recipes.setRecipeCustomName(s.db, s.userId, s.slug, text(s.body.recipeId), text(s.body.customName)));
}

/** PATCH /api/app/projects/:slug/recipes/settings — 本文は { settings }。中身は core で正規化する */
async function patchSettings(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;

  return respond(c, await recipes.setRecipeSettings(s.db, s.userId, s.slug, s.body.settings as never));
}

/** GET /api/app/projects/:id/hidden-recipes — 公開ページの表示にも使うのでログイン不要 */
async function getHidden(c: Ctx) {
  const result = await recipes.getHiddenRecipeIdList(getDb(c.env.DB), c.req.param("id")!);

  return c.json(result, 200, { "Cache-Control": "private, no-store" });
}

export function registerRecipeSettingsApi(app: Hono<Env>) {
  app.post("/api/app/projects/:slug/recipes/hidden", postHidden);
  app.post("/api/app/projects/:slug/recipes/list", postList);
  app.patch("/api/app/projects/:slug/recipes/name", patchName);
  app.patch("/api/app/projects/:slug/recipes/settings", patchSettings);
  app.get("/api/app/projects/:id/hidden-recipes", getHidden);

  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["hidden", "list", "name", "settings"]) app.all(`/api/app/projects/:slug/recipes/${path}`, methodNotAllowed);
  app.all("/api/app/projects/:id/hidden-recipes", methodNotAllowed);
}
