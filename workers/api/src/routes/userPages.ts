import type { Context, Hono } from "hono";
import { USER_PAGES, isUserPage } from "@modparks/core/pages/user";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/** GET /api/app/pages/:page — ログインが必要な画面の表示データ（本人のみ） */
async function getPage(c: Ctx) {
  const name = c.req.param("page") ?? "";
  if (!isUserPage(name)) return c.json({ error: "Not Found" }, 404);
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const data = await USER_PAGES[name]({
    db: auth.db, userId: auth.userId, query: new URL(c.req.url).searchParams, settingsKv: c.env.SETTINGS_KV, r2PublicUrl: c.env.R2_PUBLIC_URL,
    curseforgeConsoleKeySet: !!c.env.CURSEFORGE_FOR_STUDIOS_API_KEY,
  });
  return c.json(data, 200, { "Cache-Control": "private, no-store" });
}

export function registerUserPagesApi(app: Hono<Env>) {
  app.get("/api/app/pages/:page", getPage);
  app.all("/api/app/pages/:page", (c: Context) => c.body(null, 405));
}
