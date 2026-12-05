import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import { jwksResponse, metadataResponse, revokeResponse, tokenEndpointResponse, userinfoResponse } from "@modparks/core/oauth/endpoints";
import type { ApiWorkerEnv } from "../env";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * OAuth 提供側のうちセッションに依らない部分。他サービスがサーバー間で叩くため、
 * /api/app/* の同一オリジン検査は掛けない（クライアント認証とトークンで守る）。
 * authorize はログイン画面と同意画面を伴うため、Auth.js の移設までは本体に残す。
 */
const METADATA_PATHS = ["/.well-known/openid-configuration", "/.well-known/oauth-authorization-server", "/api/oauth/metadata"];

export function registerOAuthProviderApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  for (const path of METADATA_PATHS) app.get(path, () => metadataResponse());
  app.get("/api/oauth/jwks", (c: Ctx) => jwksResponse(c.env.OAUTH_ID_TOKEN_KEY));
  app.get("/api/oauth/userinfo", (c: Ctx) => userinfoResponse(getDb(c.env.DB), c.req.raw));
  app.post("/api/oauth/token", (c: Ctx) => tokenEndpointResponse({ db: getDb(c.env.DB), idTokenKey: c.env.OAUTH_ID_TOKEN_KEY }, c.req.raw));
  app.post("/api/oauth/revoke", (c: Ctx) => revokeResponse(getDb(c.env.DB), c.req.raw));

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of [...METADATA_PATHS, "/api/oauth/jwks", "/api/oauth/userinfo", "/api/oauth/token", "/api/oauth/revoke"]) app.all(path, methodNotAllowed);
}
