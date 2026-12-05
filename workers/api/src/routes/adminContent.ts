import type { Context, Hono } from "hono";
import * as content from "@modparks/core/admin/content";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import { resyncChreeId, runChreeIdMigration } from "@modparks/core/chreeid/bulkMigration";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody } from "../adminRoute";

/**
 * 管理画面のコンテンツ削除・OAuth クライアント・監査ログ・ChreeID 一括発行（/api/app/admin/*）。
 * 以前は Server Action（lib/actions/admin/content.ts・audits.ts、adminOauth.ts、adminChreeId.ts）だった。
 */
const id = (c: Context) => c.req.param("id") as string;

const isAuditKind = (value: string): value is content.AuditKind => value in content.AUDIT_TABLES;

/** 監査ログの 1 ページ。大きすぎる limit で D1 を重くしないよう上限を設ける */
const auditPage = adminRoute(async (c, admin) => {
  const kind = c.req.param("kind") as string;
  if (!isAuditKind(kind)) return { logs: [], total: 0 };
  const limit = Math.min(Math.max(Number(c.req.query("limit")) || 50, 1), 200);
  const offset = Math.max(Number(c.req.query("offset")) || 0, 0);
  return content.fetchAuditPage(admin, kind, limit, offset);
});

const chreeIdMigrate = adminRoute(async (c, admin) => {
  const config = chreeIdConfigFrom(c.env);
  if (!config) return { success: false, error: "NOT_CONFIGURED" };
  const result = await runChreeIdMigration(config, admin.db);
  console.warn("[ChreeID] bulk migration by", admin.adminId, { done: result.done, failed: result.failed, remaining: result.remaining });
  return { success: true, result };
});

const chreeIdResync = adminRoute(async (c, admin) => {
  const config = chreeIdConfigFrom(c.env);
  if (!config) return { success: false, error: "NOT_CONFIGURED" };
  const { offset } = await readBody(c);
  const result = await resyncChreeId(config, admin.db, typeof offset === "number" ? offset : 0);
  console.warn("[ChreeID] resync by", admin.adminId, { checked: result.checked, failed: result.failed, next: result.next });
  return { success: true, result };
});

export function registerAdminContentApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.delete("/api/app/admin/projects/:id", adminRoute((c, admin) => content.adminDeleteProject(admin, id(c))));
  app.delete("/api/app/admin/ideas/:id", adminRoute((c, admin) => content.adminDeleteIdea(admin, id(c))));
  app.patch("/api/app/admin/oauth-clients/:id/trusted", adminRoute(async (c, admin) => content.setOAuthClientTrusted(admin, id(c), (await readBody(c)).value === true)));
  app.patch("/api/app/admin/oauth-clients/:id/disabled", adminRoute(async (c, admin) => content.setOAuthClientDisabled(admin, id(c), (await readBody(c)).value === true)));
  app.get("/api/app/admin/audits/:kind", auditPage);
  app.post("/api/app/admin/chreeid/migrate", chreeIdMigrate);
  app.post("/api/app/admin/chreeid/resync", chreeIdResync);

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of [
    "/api/app/admin/projects/:id", "/api/app/admin/ideas/:id", "/api/app/admin/oauth-clients/:id/trusted", "/api/app/admin/oauth-clients/:id/disabled",
    "/api/app/admin/audits/:kind", "/api/app/admin/chreeid/migrate", "/api/app/admin/chreeid/resync",
  ]) app.all(path, methodNotAllowed);
}
