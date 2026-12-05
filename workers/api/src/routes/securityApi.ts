import type { Context, Hono } from "hono";
import type { ApiWorkerEnv } from "../env";
import * as security from "./security";
import * as passkeys from "./passkeys";

type Env = { Bindings: ApiWorkerEnv };

/** 本人確認を伴う設定とパスキーのルートを登録する */
export function registerSecurityApi(app: Hono<Env>) {
  app.patch("/api/app/security/username", security.patchUsername);
  app.patch("/api/app/security/email", security.patchEmail);
  app.patch("/api/app/security/password", security.patchPassword);
  app.post("/api/app/security/delete-account", security.postDeleteAccount);
  app.post("/api/app/security/deactivate", security.postDeactivate);
  app.post("/api/app/security/totp", security.postTotp);
  app.post("/api/app/security/totp/enable", security.postTotpEnable);
  app.post("/api/app/security/totp/disable", security.postTotpDisable);

  app.get("/api/app/passkeys", passkeys.getPasskeys);
  app.post("/api/app/passkeys", passkeys.postPasskey);
  app.post("/api/app/passkeys/registration-options", passkeys.postRegistrationOptions);
  app.patch("/api/app/passkeys/:id", passkeys.patchPasskey);
  app.delete("/api/app/passkeys/:id", passkeys.deletePasskey);

  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of [
    "/api/app/security/username", "/api/app/security/email", "/api/app/security/password",
    "/api/app/security/delete-account", "/api/app/security/deactivate",
    "/api/app/security/totp", "/api/app/security/totp/enable", "/api/app/security/totp/disable",
    "/api/app/passkeys", "/api/app/passkeys/registration-options", "/api/app/passkeys/:id",
  ]) app.all(path, methodNotAllowed);
}
