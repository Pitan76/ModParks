import type { Context, Hono } from "hono";
import type { ApiWorkerEnv } from "../env";
import * as tools from "./accountTools";

type Env = { Bindings: ApiWorkerEnv };

/**
 * アカウントまわりの個別機能のルートを登録する。
 * index.ts の /api/app/trusted-devices（GET）より後に呼ぶこと（405 の受け皿が GET を奪わないように）。
 */
export function registerAccountToolsApi(app: Hono<Env>) {
  app.post("/api/app/trusted-devices/current", tools.postRememberBrowser);
  app.delete("/api/app/trusted-devices", tools.deleteAllTrustedDevices);
  app.delete("/api/app/trusted-devices/:id", tools.deleteTrustedDevice);
  app.post("/api/app/oauth-apps", tools.postOAuthApp);
  app.patch("/api/app/oauth-apps/:id", tools.patchOAuthApp);
  app.delete("/api/app/oauth-apps/:id", tools.deleteOAuthApp);
  app.post("/api/app/oauth-apps/:id/secret", tools.postOAuthAppSecret);
  app.delete("/api/app/oauth-connections/:id", tools.deleteOAuthConnection);
  app.patch("/api/app/settings/creator-reward", tools.patchCreatorReward);
  app.post("/api/app/curseforge-verification", tools.postCfVerification);
  app.post("/api/app/curseforge-verification/confirm", tools.postCfVerificationConfirm);
  app.post("/api/app/chreeid/claim", tools.postChreeIdClaim);
  app.post("/api/app/versions/:id/scan-appeal", tools.postScanAppeal);

  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of [
    "/api/app/trusted-devices", "/api/app/trusted-devices/current", "/api/app/trusted-devices/:id",
    "/api/app/oauth-apps", "/api/app/oauth-apps/:id", "/api/app/oauth-apps/:id/secret", "/api/app/oauth-connections/:id",
    "/api/app/settings/creator-reward", "/api/app/curseforge-verification", "/api/app/curseforge-verification/confirm",
    "/api/app/chreeid/claim", "/api/app/versions/:id/scan-appeal",
  ]) app.all(path, methodNotAllowed);
}
