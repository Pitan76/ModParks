import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import * as trusted from "@modparks/core/auth/trustedDevice";
import * as oauthApps from "@modparks/core/oauth/apps";
import { setCreatorRewardOptIn } from "@modparks/core/settings/creatorReward";
import * as cfVerify from "@modparks/core/settings/curseforgeVerify";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import { startChreeIdClaim } from "@modparks/core/chreeid/claim";
import { createScanAppeal } from "@modparks/core/scan/appeal";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { respond } from "../appContext";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * アカウントまわりの個別機能（信頼済みデバイス・OAuth アプリ・クリエイター還元・
 * CurseForge 所有確認・ChreeID 引き取り・スキャンへの異議）。以前は Server Action だった。
 * 本体は core にあり、ここは入口として認証・本文の確認・Cookie の読み書きだけを担う。
 */

/** 入口なので、壊れた本文は 500 にせず空として扱う */
const readJson = (c: Ctx) => c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));

const isHttps = (c: Ctx) => new URL(c.req.url).protocol === "https:";

/** POST /api/app/trusted-devices/current — いま使っているブラウザを記憶する */
export async function postRememberBrowser(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const token = await trusted.createTrustedDevice(auth.db, auth.userId, c.req.header("user-agent") ?? null);
  // lib/auth/trustedDevice.ts の trustedDeviceCookieOptions と同じ属性にする
  setCookie(c, trusted.TRUSTED_DEVICE_COOKIE, token, { httpOnly: true, sameSite: "Lax", secure: isHttps(c), path: "/", maxAge: trusted.TRUSTED_DEVICE_MAX_AGE_SEC });
  return respond(c, { success: true });
}

/** DELETE /api/app/trusted-devices/:id — 今のブラウザの記憶だったなら Cookie も消す */
export async function deleteTrustedDevice(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  await trusted.revokeTrustedDevice(auth.db, auth.userId, c.req.param("id")!);
  if (await trusted.shouldClearTrustedCookie(auth.db, auth.userId, getCookie(c, trusted.TRUSTED_DEVICE_COOKIE))) deleteCookie(c, trusted.TRUSTED_DEVICE_COOKIE, { path: "/" });
  return respond(c, { success: true });
}

/** DELETE /api/app/trusted-devices — すべての記憶を取り消す */
export async function deleteAllTrustedDevices(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  await trusted.revokeAllTrustedDevices(auth.db, auth.userId);
  deleteCookie(c, trusted.TRUSTED_DEVICE_COOKIE, { path: "/" });
  return respond(c, { success: true });
}

/** OAuth アプリの本文を確かめる。不正なら 400 の応答 */
async function readAppInput(c: Ctx) {
  const body = await readJson(c);

  return oauthApps.isOAuthAppInput(body) ? body : c.json({ error: "invalid_body" }, 400);
}

/** POST /api/app/oauth-apps */
export async function postOAuthApp(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const input = await readAppInput(c);
  if (input instanceof Response) return input;

  return respond(c, await oauthApps.createOAuthApp(auth.db, auth.userId, input));
}

/** PATCH /api/app/oauth-apps/:id */
export async function patchOAuthApp(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const input = await readAppInput(c);
  if (input instanceof Response) return input;

  return respond(c, await oauthApps.updateOAuthApp(auth.db, auth.userId, c.req.param("id")!, input));
}

/** POST /api/app/oauth-apps/:id/secret — シークレットの再発行。平文はこの応答でしか返さない */
export async function postOAuthAppSecret(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await oauthApps.regenerateOAuthAppSecret(auth.db, auth.userId, c.req.param("id")!));
}

/** DELETE /api/app/oauth-apps/:id */
export async function deleteOAuthApp(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await oauthApps.deleteOAuthApp(auth.db, auth.userId, c.req.param("id")!));
}

/** DELETE /api/app/oauth-connections/:id — 連携中アプリの解除（発行済みトークンも失効） */
export async function deleteOAuthConnection(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await oauthApps.revokeOAuthConnection(auth.db, auth.userId, c.req.param("id")!));
}

/** PATCH /api/app/settings/creator-reward — 本文は { optIn } */
export async function patchCreatorReward(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { optIn } = await readJson(c);

  return respond(c, await setCreatorRewardOptIn(auth.db, auth.userId, optIn === true));
}

/** POST /api/app/curseforge-verification — 本文は { projectId }。確認コードを発行する */
export async function postCfVerification(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { projectId } = await readJson(c);

  return respond(c, await cfVerify.startCfVerification(auth.db, auth.userId, typeof projectId === "string" ? projectId : ""));
}

/** POST /api/app/curseforge-verification/confirm */
export async function postCfVerificationConfirm(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await cfVerify.confirmCfVerification(auth.db, auth.userId, c.env.CURSEFORGE_FOR_STUDIOS_API_KEY ?? ""));
}

/** POST /api/app/chreeid/claim */
export async function postChreeIdClaim(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await startChreeIdClaim(chreeIdConfigFrom(c.env), auth.db, auth.userId));
}

/** POST /api/app/versions/:id/scan-appeal — フォームは { reason } */
export async function postScanAppeal(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const form = await c.req.formData();
  const result = await createScanAppeal(auth.db, auth.userId, c.req.param("id")!, form.get("reason") as string | null);

  return respond(c, "success" in result ? { success: true } : result);
}
