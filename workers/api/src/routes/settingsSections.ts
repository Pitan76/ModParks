import type { Context, Hono } from "hono";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import { SETTINGS_SECTIONS, isSettingsSection } from "@modparks/core/settings/sections";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/** GET /api/app/settings/sections/:section — 設定画面の各セクションの表示データ（本人のみ） */
async function getSection(c: Ctx) {
  const section = c.req.param("section") ?? "";
  if (!isSettingsSection(section)) return c.json({ error: "Not Found" }, 404);
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const data = await SETTINGS_SECTIONS[section]({
    db: auth.db, userId: auth.userId, settingsKv: c.env.SETTINGS_KV,
    chreeIdUrl: chreeIdConfigFrom(c.env)?.issuer ?? null, githubAppSlug: c.env.GITHUB_APP_SLUG,
  });
  return c.json(data, 200, { "Cache-Control": "private, no-store" });
}

export function registerSettingsSectionsApi(app: Hono<Env>) {
  app.get("/api/app/settings/sections/:section", getSection);
  app.all("/api/app/settings/sections/:section", (c: Context) => c.body(null, 405));
}
