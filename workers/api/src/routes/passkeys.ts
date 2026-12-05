import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { RegistrationResponseJSON } from "@simplewebauthn/types";
import type { Database } from "@modparks/core/db/client";
import * as passkeys from "@modparks/core/settings/passkeys";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { respond } from "../appContext";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * パスキーの登録・一覧・名前変更・削除（/api/app/passkeys/*）。以前は Server Action だった。
 * 暗号処理は認証サイドカー（AUTH）で行う。
 */

/** lib/webauthn/challenge.ts と同じ名前・寿命にする。どちらの経路で始めても続きを受けられるように */
const CHALLENGE_COOKIE = "webauthn_challenge_reg";
const CHALLENGE_MAX_AGE_SEC = 300;

function challengeStore(c: Ctx): passkeys.ChallengeStore {
  const secure = new URL(c.req.url).protocol === "https:";
  return {
    get: async () => getCookie(c, CHALLENGE_COOKIE),
    set: (value) => setCookie(c, CHALLENGE_COOKIE, value, { httpOnly: true, secure, sameSite: "Strict", path: "/", maxAge: CHALLENGE_MAX_AGE_SEC }),
    clear: () => { deleteCookie(c, CHALLENGE_COOKIE, { path: "/" }); },
  };
}

const passkeyDeps = (c: Ctx, db: Database): passkeys.PasskeyDeps => ({
  db,
  auth: c.env.AUTH,
  rp: passkeys.rpContextFromUrl(c.req.url),
  challenge: challengeStore(c),
});

/** 入口なので、壊れた本文は 500 にせず空として扱う */
const readJson = (c: Ctx) => c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** GET /api/app/passkeys */
export async function getPasskeys(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return c.json(await passkeys.listPasskeys(auth.db, auth.userId), 200, { "Cache-Control": "private, no-store" });
}

/** POST /api/app/passkeys/registration-options — 登録の 1 往復目 */
export async function postRegistrationOptions(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const options = await passkeys.startPasskeyRegistration(passkeyDeps(c, auth.db), auth.userId);
  return c.json(options, 200, { "Cache-Control": "private, no-store" });
}

/** POST /api/app/passkeys — 登録の 2 往復目。本文は { response, name } */
export async function postPasskey(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { response, name } = await readJson(c);
  if (typeof response !== "object" || response === null) return c.json({ error: "VERIFICATION_FAILED" }, 400);

  return respond(c, await passkeys.finishPasskeyRegistration(passkeyDeps(c, auth.db), auth.userId, response as RegistrationResponseJSON, text(name)));
}

/** PATCH /api/app/passkeys/:id — 本文は { name } */
export async function patchPasskey(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { name } = await readJson(c);

  return respond(c, await passkeys.renamePasskey(auth.db, auth.userId, c.req.param("id")!, text(name)));
}

/** DELETE /api/app/passkeys/:id */
export async function deletePasskey(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await passkeys.deletePasskey(auth.db, auth.userId, c.req.param("id")!));
}
