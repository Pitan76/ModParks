import { describe, expect, it } from "vitest";
import { app } from "../workers/api/src/index";
import type { ApiWorkerEnv } from "../workers/api/src/env";

/** /api/app/admin/* のうち、DB に触れる前に決まる振る舞い（CSRF・未ログイン・405） */
const ORIGIN = "https://modparks.pitan76.net";
const env = { NEXT_PUBLIC_APP_URL: ORIGIN, AUTH_SECRET: "x".repeat(40) } as unknown as ApiWorkerEnv;

const call = (method: string, path: string, origin = ORIGIN) => app.request(`${ORIGIN}${path}`, { method, headers: { origin } }, env);

const ROUTES: [string, string][] = [
  ["PATCH", "/api/app/admin/users/u1/role"],
  ["POST", "/api/app/admin/users/u1/suspension"],
  ["POST", "/api/app/admin/users/u1/premium"],
  ["DELETE", "/api/app/admin/users/u1/premium"],
  ["PATCH", "/api/app/admin/users/u1/username"],
  ["DELETE", "/api/app/admin/users/u1"],
  ["DELETE", "/api/app/admin/users/u1/hard"],
  ["POST", "/api/app/admin/users/purge-deleted"],
  ["DELETE", "/api/app/admin/projects/p1"],
  ["DELETE", "/api/app/admin/ideas/i1"],
  ["PATCH", "/api/app/admin/oauth-clients/c1/trusted"],
  ["PATCH", "/api/app/admin/oauth-clients/c1/disabled"],
  ["POST", "/api/app/admin/chreeid/migrate"],
  ["POST", "/api/app/admin/chreeid/resync"],
  ["POST", "/api/app/admin/ddos/under-attack"],
  ["POST", "/api/app/admin/tags"],
  ["PATCH", "/api/app/admin/tags/t1"],
  ["DELETE", "/api/app/admin/platforms/p1"],
  ["PATCH", "/api/app/admin/app-settings"],
  ["POST", "/api/app/admin/runtime/features"],
  ["POST", "/api/app/admin/runtime/mode"],
  ["POST", "/api/app/admin/runtime/snapshot"],
  ["PATCH", "/api/app/admin/reports/r1"],
  ["POST", "/api/app/admin/posts/p1/unpublish"],
  ["DELETE", "/api/app/admin/comments/c1"],
  ["POST", "/api/app/admin/users/u1/suspend"],
  ["POST", "/api/app/admin/trust/adjust"],
  ["POST", "/api/app/admin/trust/u1/adjust"],
  ["POST", "/api/app/admin/trust/u1/tier-override"],
  ["POST", "/api/app/admin/trust/u1/frozen"],
  ["POST", "/api/app/admin/trust/u1/events/e1/reverse"],
  ["POST", "/api/app/admin/trust/u1/recompute"],
  ["POST", "/api/app/admin/scan-appeals/a1/review"],
  ["POST", "/api/app/admin/versions/v1/scan-status"],
  ["POST", "/api/app/admin/recipe/reindex"],
  ["POST", "/api/app/admin/backups"],
  ["POST", "/api/app/admin/backups/restore"],
  ["POST", "/api/app/admin/backups/merge"],
  ["POST", "/api/app/admin/backups/delete"],
];

describe("/api/app/admin/*", () => {
  it.each(ROUTES)("%s %s は他サイトからなら 403", async (method, path) => {
    expect((await call(method, path, "https://evil.example")).status).toBe(403);
  });

  it.each([...ROUTES, ["GET", "/api/app/admin/audits/settings"], ["GET", "/api/app/admin/backups"], ["GET", "/api/app/admin/backups/download?key=backup/x.json"]])("%s %s は未ログインなら 401", async (method, path) => {
    expect((await call(method, path)).status).toBe(401);
  });

  it.each([["GET", "/api/app/admin/users/u1/role"], ["PUT", "/api/app/admin/projects/p1"], ["POST", "/api/app/admin/audits/settings"]])("%s %s は 405", async (method, path) => {
    expect((await call(method, path)).status).toBe(405);
  });
});
