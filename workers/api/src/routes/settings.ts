import type { Context } from "hono";
import { getDb } from "@modparks/core/db/client";
import * as settings from "@modparks/core/settings/userSettings";
import * as credentials from "@modparks/core/settings/credentials";
import { updateProfileForm } from "@modparks/core/profile/edit";
import { isFollowListType, listFollows } from "@modparks/core/profile/follows";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { serverErrorsFor } from "../serverErrors";
import { respond } from "../appContext";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * 設定画面とプロフィール編集（/api/app/settings/* ほか）。以前は Server Action だった。
 * 本体は core/settings・core/profile にあり、ここは入口として認証と本文の確認だけを担う。
 */

/** 入口なので、壊れた本文は 500 にせず空として扱う */
const readJson = (c: Ctx) => c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));

const text = (value: unknown) => (typeof value === "string" ? value : "");

const invalid = (c: Ctx) => c.json({ error: "invalid_body" }, 400);

/** PATCH /api/app/settings/profile — 本文は { displayName, bio, avatarUrl, links } */
export async function patchProfile(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const b = await readJson(c);

  return respond(c, await settings.updateProfile(auth.db, auth.userId, { displayName: text(b.displayName), bio: text(b.bio), avatarUrl: text(b.avatarUrl), links: text(b.links) }));
}

/** PATCH /api/app/settings/locale — 本文は { locale } */
export async function patchLocale(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { locale } = await readJson(c);
  if (locale !== "ja" && locale !== "en") return invalid(c);

  return respond(c, await settings.updateLocale(auth.db, auth.userId, locale));
}

/** PATCH /api/app/settings/avatar — 本文は { avatarUrl } */
export async function patchAvatar(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { avatarUrl } = await readJson(c);

  return respond(c, await settings.updateAvatar(auth.db, auth.userId, text(avatarUrl)));
}

/** PATCH /api/app/settings/github-visibility — 本文は { show } */
export async function patchGithubVisibility(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { show } = await readJson(c);

  return respond(c, await settings.toggleGithubVisibility(auth.db, serverErrorsFor(c.req.raw), auth.userId, show === true));
}

/** PATCH /api/app/settings/posting */
export async function patchPosting(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const body = await readJson(c);
  if (!settings.isPostingSettings(body)) return invalid(c);

  return respond(c, await settings.updatePostingSettings(auth.db, auth.userId, body));
}

/** PATCH /api/app/settings/integrations — 本文は { modrinthKey, curseforgeUploadApiToken? } */
export async function patchIntegrations(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { modrinthKey, curseforgeUploadApiToken } = await readJson(c);
  const curseforge = typeof curseforgeUploadApiToken === "string" ? curseforgeUploadApiToken : undefined;

  return respond(c, await settings.updateIntegrations(auth.db, auth.userId, text(modrinthKey), curseforge));
}

/** POST /api/app/settings/onboarding-complete */
export async function postOnboardingComplete(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await settings.completeOnboarding(auth.db, serverErrorsFor(c.req.raw), auth.userId));
}

/** POST /api/app/api-keys — 本文は { name }。生のキーはこの応答でしか返さない */
export async function postApiKey(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { name } = await readJson(c);

  return respond(c, await credentials.generateApiKey(auth.db, auth.userId, text(name)));
}

/** DELETE /api/app/api-keys/:id */
export async function deleteApiKey(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await credentials.deleteApiKey(auth.db, auth.userId, c.req.param("id")!));
}

/** DELETE /api/app/oauth-accounts/:provider */
export async function deleteOAuthAccount(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const provider = c.req.param("provider");
  if (!credentials.isOAuthProvider(provider)) return c.json({ error: "Not Found" }, 404);

  return respond(c, await credentials.disconnectOAuthProvider(auth.db, auth.userId, provider));
}

/** PATCH /api/app/profile — プロフィール編集フォーム（FormData） */
export async function patchProfileForm(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await updateProfileForm(auth.db, auth.userId, await c.req.formData()));
}

/** GET /api/app/users/:username/follows?type=followers|following — 公開情報なのでログイン不要 */
export async function getFollows(c: Ctx) {
  const type = c.req.query("type");
  if (!isFollowListType(type)) return invalid(c);

  const list = await listFollows(getDb(c.env.DB), c.req.param("username")!, type);
  if (!list) return c.json({ error: "User not found" }, 404);

  return c.json(list, 200, { "Cache-Control": "private, no-store" });
}
