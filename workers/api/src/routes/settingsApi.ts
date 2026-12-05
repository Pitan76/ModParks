import type { Context, Hono } from "hono";
import type { ApiWorkerEnv } from "../env";
import * as settings from "./settings";

type Env = { Bindings: ApiWorkerEnv };

/** 設定画面とプロフィール編集のルートを登録する */
export function registerSettingsApi(app: Hono<Env>) {
  app.patch("/api/app/settings/profile", settings.patchProfile);
  app.patch("/api/app/settings/locale", settings.patchLocale);
  app.patch("/api/app/settings/avatar", settings.patchAvatar);
  app.patch("/api/app/settings/github-visibility", settings.patchGithubVisibility);
  app.patch("/api/app/settings/posting", settings.patchPosting);
  app.patch("/api/app/settings/integrations", settings.patchIntegrations);
  app.post("/api/app/settings/onboarding-complete", settings.postOnboardingComplete);
  app.post("/api/app/api-keys", settings.postApiKey);
  app.delete("/api/app/api-keys/:id", settings.deleteApiKey);
  app.delete("/api/app/oauth-accounts/:provider", settings.deleteOAuthAccount);
  app.patch("/api/app/profile", settings.patchProfileForm);
  app.get("/api/app/users/:username/follows", settings.getFollows);

  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of [
    "/api/app/settings/profile", "/api/app/settings/locale", "/api/app/settings/avatar", "/api/app/settings/github-visibility",
    "/api/app/settings/posting", "/api/app/settings/integrations", "/api/app/settings/onboarding-complete",
    "/api/app/api-keys", "/api/app/api-keys/:id", "/api/app/oauth-accounts/:provider", "/api/app/profile", "/api/app/users/:username/follows",
  ]) app.all(path, methodNotAllowed);
}
