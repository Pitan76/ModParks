import type { Context, Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { eq } from "drizzle-orm";
import { getDb } from "@modparks/core/db/client";
import { users } from "@modparks/core/db/schema";
import { checkRateLimit, readClientIp } from "@modparks/core/rate-limit";
import { TRUSTED_DEVICE_COOKIE, isTrustedDevice } from "@modparks/core/auth/trustedDevice";
import { generateAuthenticationOptions } from "@modparks/core/auth/authWorker";
import { rpContextFromUrl } from "@modparks/core/settings/passkeys";
import type { ApiWorkerEnv } from "../env";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * ログイン画面がサインイン前に呼ぶ補助 API。Auth.js 本体（/api/auth/[...nextauth]）は本体に残り、
 * このパスだけを完全一致でこちらへ回している。応答は移設前の Next ルートと同じ。
 */

/** lib/webauthn/challenge.ts と同じ名前・寿命。検証は Auth.js の passkey プロバイダが本体で読む */
const AUTH_CHALLENGE_COOKIE = "webauthn_challenge_auth";
const CHALLENGE_MAX_AGE_SEC = 300;

const rateLimited = (c: Ctx, db: ReturnType<typeof getDb>, action: string, limit: number, windowMs: number, subject?: string) =>
  checkRateLimit(db, action, limit, windowMs, subject, readClientIp(c.req.raw.headers));

/**
 * POST /api/auth/check-2fa — 2FA 入力欄を出すべきか。
 * 存在しないメールでも 200 / false を返す。404 を返すとアカウントの有無を列挙できてしまうため。
 */
export async function postCheck2fa(c: Ctx) {
  const body = await c.req.json<{ email?: unknown }>().catch(() => ({} as { email?: unknown }));
  const email = typeof body.email === "string" ? body.email : "";
  if (!email) return c.json({ error: "Email is required" }, 400);

  const db = getDb(c.env.DB);
  if (!(await rateLimited(c, db, "auth-check-2fa", 20, 10 * 60 * 1000, email)).success) return c.json({ error: "Too many requests" }, 429);

  const user = await db.select({ id: users.id, twoFactorEnabled: users.twoFactorEnabled }).from(users).where(eq(users.email, email)).get();
  if (!user?.twoFactorEnabled) return c.json({ twoFactorEnabled: false });

  // 記憶済みのブラウザには入力欄自体を出さない（実際の省略判定はログイン側でも行う）
  const trusted = await isTrustedDevice(db, user.id, getCookie(c, TRUSTED_DEVICE_COOKIE));
  return c.json({ twoFactorEnabled: !trusted });
}

/**
 * POST /api/auth/passkey/authenticate — パスキーログインの 1 往復目。
 * discoverable credential 前提で allowCredentials は空にし、アカウントの選択はブラウザに委ねる。
 */
export async function postPasskeyAuthenticate(c: Ctx) {
  const db = getDb(c.env.DB);
  if (!(await rateLimited(c, db, "passkey-auth-options", 30, 10 * 60 * 1000)).success) return c.json({ error: "Too many requests" }, 429);

  const { rpId } = rpContextFromUrl(c.req.url);
  const options = await generateAuthenticationOptions(c.env.AUTH, { rpID: rpId, userVerification: "preferred" });

  const secure = new URL(c.req.url).protocol === "https:";
  setCookie(c, AUTH_CHALLENGE_COOKIE, options.challenge, { httpOnly: true, secure, sameSite: "Strict", path: "/", maxAge: CHALLENGE_MAX_AGE_SEC });
  return c.json(options);
}

export function registerLoginAssistApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.post("/api/auth/check-2fa", postCheck2fa);
  app.post("/api/auth/passkey/authenticate", postPasskeyAuthenticate);

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["/api/auth/check-2fa", "/api/auth/passkey/authenticate"]) app.all(path, methodNotAllowed);
}
