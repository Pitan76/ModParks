import type { Context, Hono } from "hono";
import { callRecipeAdmin, isRecipeAdminOp } from "@modparks/core/admin/recipeCdn";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody } from "../adminRoute";

/**
 * レシピCDNの管理操作（POST /api/app/admin/recipe/:op）。以前は Server Action（lib/actions/adminRecipe.ts・adminRecipeLimits.ts）だった。
 * 操作名は core の一覧にあるものだけを受け、CDN の任意のパスは中継しない。
 */
const postRecipeOp = adminRoute(async (c) => {
  const op = c.req.param("op") as string;
  if (!isRecipeAdminOp(op)) return { error: "Unknown operation" };
  if (!c.env.RECIPE_CDN_SECRET) return { error: "RECIPE_CDN_SECRET is not configured on modparks-api" };

  return callRecipeAdmin({ cdnUrl: c.env.NEXT_PUBLIC_RECIPE_CDN_URL, secret: c.env.RECIPE_CDN_SECRET }, op, await readBody(c));
});

export function registerAdminRecipeApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.post("/api/app/admin/recipe/:op", postRecipeOp);
  app.all("/api/app/admin/recipe/:op", (c: Context) => c.body(null, 405));
}
