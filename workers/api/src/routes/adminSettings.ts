import type { Context, Hono } from "hono";
import * as settings from "@modparks/core/admin/settings";
import type { AppSettings } from "@modparks/core/config/appSettings";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody } from "../adminRoute";

/** 管理画面のタグ・プラットフォーム・アプリ設定（/api/app/admin/*）。以前は Server Action だった */
const id = (c: Context) => c.req.param("id") as string;
const text = (value: unknown) => (typeof value === "string" ? value : "");
const optional = (value: unknown) => (typeof value === "string" ? value : undefined);

export function registerAdminSettingsApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.post("/api/app/admin/tags", adminRoute(async (c, admin) => {
    const b = await readBody(c);
    return settings.createTag(admin, text(b.name), text(b.slug), optional(b.description));
  }));
  app.patch("/api/app/admin/tags/:id", adminRoute(async (c, admin) => {
    const b = await readBody(c);
    return settings.updateTag(admin, id(c), text(b.name), text(b.slug), optional(b.description));
  }));
  app.delete("/api/app/admin/tags/:id", adminRoute((c, admin) => settings.deleteTag(admin, id(c))));
  app.post("/api/app/admin/platforms", adminRoute(async (c, admin) => {
    const b = await readBody(c);
    return settings.createPlatform(admin, text(b.name), text(b.slug), optional(b.iconUrl));
  }));
  app.patch("/api/app/admin/platforms/:id", adminRoute(async (c, admin) => {
    const b = await readBody(c);
    return settings.updatePlatform(admin, id(c), text(b.name), text(b.slug), optional(b.iconUrl));
  }));
  app.delete("/api/app/admin/platforms/:id", adminRoute((c, admin) => settings.deletePlatform(admin, id(c))));
  // 中身は core 側で正規化とスキーマ検証を通すので、ここでは形を問わず渡す
  app.patch("/api/app/admin/app-settings", adminRoute(async (c, admin) =>
    settings.updateAppSettings(admin, { kv: c.env.SETTINGS_KV, resendKey: c.env.AUTH_RESEND_KEY }, (await readBody(c)) as Partial<AppSettings>)));

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["/api/app/admin/tags", "/api/app/admin/tags/:id", "/api/app/admin/platforms", "/api/app/admin/platforms/:id", "/api/app/admin/app-settings"]) app.all(path, methodNotAllowed);
}
