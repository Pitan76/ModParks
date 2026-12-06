import type { Context, Hono } from "hono";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import { ADMIN_PAGES, adminGate, isAdminPage } from "@modparks/core/admin/pages";
import type { ApiWorkerEnv } from "../env";
import { requireAdmin } from "../adminRoute";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * 管理画面の表示データ（/api/app/admin/pages/:page）と入口の確認（/api/app/admin/gate）。
 * 以前は各ページ（サーバーコンポーネント）とレイアウトが描画時に読んでいた。
 */
const noStore = { "Cache-Control": "private, no-store" };

async function getGate(c: Ctx) {
  const admin = await requireAdmin(c);
  if (admin instanceof Response) return admin;
  return c.json(await adminGate(admin), 200, noStore);
}

async function getPage(c: Ctx) {
  const name = c.req.param("page") ?? "";
  if (!isAdminPage(name)) return c.json({ error: "Not Found" }, 404);
  const admin = await requireAdmin(c);
  if (admin instanceof Response) return admin;

  const data = await ADMIN_PAGES[name]({
    admin, query: new URL(c.req.url).searchParams,
    storage: c.env.modparks_storage, settingsKv: c.env.SETTINGS_KV, chreeIdEnabled: chreeIdConfigFrom(c.env) !== null, env: c.env,
  });
  return c.json(data, 200, noStore);
}

export function registerAdminPagesApi(app: Hono<Env>) {
  app.get("/api/app/admin/gate", getGate);
  app.get("/api/app/admin/pages/:page", getPage);
  app.all("/api/app/admin/gate", (c: Context) => c.body(null, 405));
  app.all("/api/app/admin/pages/:page", (c: Context) => c.body(null, 405));
}
