import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import { githubAppConfig } from "@modparks/core/github/app";
import { linkInstallation, unlinkInstallation } from "@modparks/core/github/installation";
import type { ApiWorkerEnv } from "../env";
import { readSession } from "../session";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * GET /api/github/app/setup — GitHub App のインストール完了後に GitHub から戻ってくる先（App 設定の Setup URL）。
 * 以前は Next のルート。URL は GitHub App に登録済みなので変えない。
 */
const PATH = "/api/github/app/setup";
const result = (c: Ctx, status: string) => c.redirect(`/ja/settings/integration?githubApp=${status}`);

/**
 * 未ログインだと誰に紐づければよいか決められない（Marketplace や App のページから直接入れた場合）。
 * installation_id を落とすと紐づけられなくなるので、ログイン後にここへ戻して続きから処理する。
 */
function toSignIn(c: Ctx, installationId: number, setupAction: string | undefined) {
  const back = `${PATH}?installation_id=${installationId}${setupAction ? `&setup_action=${encodeURIComponent(setupAction)}` : ""}`;
  return c.redirect(`/api/auth/signin?callbackUrl=${encodeURIComponent(back)}`);
}

async function getSetup(c: Ctx) {
  const installationId = Number(c.req.query("installation_id") ?? NaN);
  const setupAction = c.req.query("setup_action");
  if (!Number.isInteger(installationId)) return result(c, "error");
  if (!c.env.AUTH_SECRET) return c.json({ error: "AUTH_SECRET is not configured on modparks-api" }, 503);

  const db = getDb(c.env.DB);
  const session = await readSession(db, c.req.raw, c.env.AUTH_SECRET);
  if (!session) return toSignIn(c, installationId, setupAction);

  try {
    if (setupAction === "delete") {
      await unlinkInstallation(db, session.userId, installationId);
      return result(c, "removed");
    }
    const app = githubAppConfig(c.env.GITHUB_APP_ID, c.env.GITHUB_APP_PRIVATE_KEY);
    if (!app) throw new Error("GitHub App is not configured.");
    await linkInstallation(db, app, session.userId, installationId);
    return result(c, "connected");
  } catch (e) {
    console.error("GitHub App setup failed:", e);
    return result(c, "error");
  }
}

export function registerGithubAppSetupApi(app: Hono<Env>) {
  app.get(PATH, getSetup);
  app.all(PATH, (c: Context) => c.body(null, 405));
}
