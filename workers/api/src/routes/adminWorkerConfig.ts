import type { Context, Hono } from "hono";
import type { AdminContext } from "@modparks/core/admin/context";
import { requireTotp } from "@modparks/core/admin/reauth";
import { cloudflareApiConfigFrom } from "@modparks/core/admin/cloudflareSecrets";
import { githubConfigRepoFrom } from "@modparks/core/admin/githubConfigRepo";
import * as secrets from "@modparks/core/admin/workerSecrets";
import * as vars from "@modparks/core/admin/workerVars";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody } from "../adminRoute";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * 管理画面の Worker シークレット・vars（/api/app/admin/secrets/*・/api/app/admin/vars）。以前は Server Action だった。
 * シークレットの書き換えと表示は TOTP で確かめ直す。
 */
const text = (v: unknown) => (typeof v === "string" ? v : "");

/** TOTP の失敗は移設前と同じく { error } で返す（画面がこの文字列で分岐する） */
async function withTotp<T>(c: Ctx, admin: AdminContext, totpToken: unknown, run: () => Promise<T>) {
  try {
    await requireTotp(admin.db, c.env.AUTH, admin.adminId, text(totpToken));
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unauthorized" };
  }
  return run();
}

const name = (c: Ctx) => c.req.param("name") ?? "";

const getSecrets = adminRoute(async (c) => secrets.listSecrets(cloudflareApiConfigFrom(c.env)));

const postSecret = adminRoute(async (c, admin) => {
  const b = await readBody(c);
  return withTotp(c, admin, b.totpToken, () => secrets.setSecret(admin, cloudflareApiConfigFrom(c.env), text(b.name), text(b.value)));
});

const deleteSecret = adminRoute(async (c, admin) => {
  const b = await readBody(c);
  return withTotp(c, admin, b.totpToken, () => secrets.removeSecret(admin, cloudflareApiConfigFrom(c.env), name(c)));
});

const postReveal = adminRoute(async (c, admin) => {
  const b = await readBody(c);
  return withTotp(c, admin, b.totpToken, () => secrets.revealSecret(admin, c.env as unknown as Record<string, unknown>, name(c)));
});

const getVars = adminRoute(async (c) => vars.listWorkerVars(githubConfigRepoFrom(c.env)));

/** changes は文字列の値だけを拾う */
function readChanges(raw: unknown): Record<string, string> {
  if (typeof raw !== "object" || raw === null) return {};
  return Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string"));
}

const postVars = adminRoute(async (c, admin) => {
  const b = await readBody(c);
  return vars.proposeWorkerVarsChange(admin, githubConfigRepoFrom(c.env), readChanges(b.changes));
});

export function registerAdminWorkerConfigApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.get("/api/app/admin/secrets", getSecrets);
  app.post("/api/app/admin/secrets", postSecret);
  app.delete("/api/app/admin/secrets/:name", deleteSecret);
  app.post("/api/app/admin/secrets/:name/reveal", postReveal);
  app.get("/api/app/admin/vars", getVars);
  app.post("/api/app/admin/vars", postVars);

  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["secrets", "secrets/:name", "secrets/:name/reveal", "vars"]) app.all(`/api/app/admin/${path}`, methodNotAllowed);
}
