import type { Context } from "hono";
import type { Database } from "@modparks/core/db/client";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import { readAppSettings } from "@modparks/core/config/readSettings";
import { checkRateLimit, readClientIp } from "@modparks/core/rate-limit";
import * as account from "@modparks/core/settings/account";
import * as twoFactor from "@modparks/core/settings/twoFactor";
import type { SecurityDeps } from "@modparks/core/settings/securityContext";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { respond } from "../appContext";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * 本人確認を伴う設定（/api/app/security/*）。以前は Server Action だった。
 * 本体は core/settings にあり、ここは入口として認証と本文の確認だけを担う。
 * bcrypt と TOTP は認証サイドカー（AUTH）で計算する。
 */

/** 入口なので、壊れた本文は 500 にせず空として扱う */
const readJson = (c: Ctx) => c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));

const text = (value: unknown) => (typeof value === "string" ? value : "");
const optionalText = (value: unknown) => (typeof value === "string" ? value : undefined);

const securityDeps = (c: Ctx, db: Database): SecurityDeps => ({ db, auth: c.env.AUTH, chreeId: chreeIdConfigFrom(c.env) });

/** PATCH /api/app/security/username — 本文は { username } */
export async function patchUsername(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { username } = await readJson(c);

  return respond(c, await account.changeUsername(auth.db, auth.userId, text(username)));
}

/** PATCH /api/app/security/email — 本文は { email, password } */
export async function patchEmail(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { email, password } = await readJson(c);
  const { blockedEmailDomains } = await readAppSettings(c.env.SETTINGS_KV);

  return respond(c, await account.changeEmail(securityDeps(c, auth.db), auth.userId, text(email), optionalText(password), blockedEmailDomains));
}

/** PATCH /api/app/security/password — 本文は { oldPassword, newPassword, totpToken? } */
export async function patchPassword(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const b = await readJson(c);

  return respond(c, await twoFactor.changePassword(securityDeps(c, auth.db), auth.userId, text(b.oldPassword), text(b.newPassword), optionalText(b.totpToken)));
}

/** POST /api/app/security/delete-account — 本文は { passwordOrToken? } */
export async function postDeleteAccount(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { passwordOrToken } = await readJson(c);

  return respond(c, await account.deleteAccount(securityDeps(c, auth.db), auth.userId, optionalText(passwordOrToken)));
}

/** POST /api/app/security/deactivate — 本文は { passwordOrToken? } */
export async function postDeactivate(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { passwordOrToken } = await readJson(c);

  return respond(c, await account.deactivateAccount(securityDeps(c, auth.db), auth.userId, optionalText(passwordOrToken)));
}

/** POST /api/app/security/totp — シークレットを発行する（まだ有効にはしない） */
export async function postTotp(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await twoFactor.generateTotpSecret(securityDeps(c, auth.db), auth.userId));
}

/** POST /api/app/security/totp/enable — 本文は { token } */
export async function postTotpEnable(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { token } = await readJson(c);
  const clientIp = readClientIp(c.req.raw.headers);
  // Next の checkRateLimit("2fa_verify", 10, 5 分) と同じ枠。同じ行を数えるので両経路で共有される
  const allowAttempt = async () => (await checkRateLimit(auth.db, "2fa_verify", 10, 5 * 60 * 1000, undefined, clientIp)).success;

  return respond(c, await twoFactor.verifyAndEnableTotp(securityDeps(c, auth.db), auth.userId, text(token), allowAttempt));
}

/** POST /api/app/security/totp/disable — 本文は { passwordOrToken } */
export async function postTotpDisable(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { passwordOrToken } = await readJson(c);

  return respond(c, await twoFactor.disableTotp(securityDeps(c, auth.db), auth.userId, text(passwordOrToken)));
}
