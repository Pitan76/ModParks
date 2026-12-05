import type { Context, Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { Auth } from "@auth/core";
import { getDb } from "@modparks/core/db/client";
import { buildAuthConfig } from "@modparks/core/auth/authjs/config";
import type { AuthDeps } from "@modparks/core/auth/authjs/deps";
import { TRUSTED_DEVICE_COOKIE } from "@modparks/core/auth/trustedDevice";
import { readClientIp } from "@modparks/core/rate-limit";
import { rpContextFromUrl } from "@modparks/core/settings/passkeys";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import type { ApiWorkerEnv } from "../env";
import { readSessionUserId } from "../session";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * Auth.js（/api/auth/*）。next-auth/react の signIn・signOut・useSession が叩く REST をそのまま受ける。
 * 設定は core を Next と共有し、Cookie 名・暗号化も既定のままなので、移設前のセッションは切れない。
 */

/** loginAssist.ts の発行側と同じ名前 */
const AUTH_CHALLENGE_COOKIE = "webauthn_challenge_auth";

function authDeps(c: Ctx): AuthDeps {
  const env = c.env;
  return {
    db: getDb(env.DB),
    settingsKv: env.SETTINGS_KV,
    authWorker: async () => env.AUTH,
    secrets: {
      github: { id: env.AUTH_GITHUB_ID, secret: env.AUTH_GITHUB_SECRET },
      google: { id: env.AUTH_GOOGLE_ID, secret: env.AUTH_GOOGLE_SECRET },
      resendKey: env.AUTH_RESEND_KEY,
      chreeId: chreeIdConfigFrom(env),
    },
    authSecret: env.AUTH_SECRET,
    request: async () => ({
      clientIp: readClientIp(c.req.raw.headers),
      trustedDeviceToken: getCookie(c, TRUSTED_DEVICE_COOKIE),
      rp: rpContextFromUrl(c.req.url),
      sessionUserId: await readSessionUserId(c.req.raw, env.AUTH_SECRET),
      challenge: {
        get: async () => getCookie(c, AUTH_CHALLENGE_COOKIE),
        set: (value) => setCookie(c, AUTH_CHALLENGE_COOKIE, value, { httpOnly: true, sameSite: "Strict", path: "/" }),
        clear: () => { deleteCookie(c, AUTH_CHALLENGE_COOKIE, { path: "/" }); },
      },
    }),
    defer: (task) => c.executionCtx.waitUntil(task()),
  };
}

/**
 * Auth() の応答に、コールバック中に Context へ積んだ Set-Cookie（チャレンジの削除）を足す。
 * Auth() は自前の Response を返すため、そのままだと Context 側の Cookie が落ちる。
 */
function withContextCookies(c: Ctx, res: Response): Response {
  const extra = c.res.headers.getSetCookie();
  if (extra.length === 0) return res;

  const merged = new Response(res.body, res);
  for (const cookie of extra) merged.headers.append("Set-Cookie", cookie);
  return merged;
}

export async function handleAuth(c: Ctx) {
  if (!c.env.AUTH_SECRET) return c.json({ error: "AUTH_SECRET is not configured on modparks-api" }, 503);

  const res = await Auth(c.req.raw, { ...buildAuthConfig(authDeps(c)), secret: c.env.AUTH_SECRET, basePath: "/api/auth", trustHost: true });
  return withContextCookies(c, res);
}

/** loginAssist の固定パスを先に登録してから呼ぶこと */
export function registerAuthJsApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.on(["GET", "POST"], "/api/auth/*", handleAuth);
}
