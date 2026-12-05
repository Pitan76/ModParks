import { describe, expect, it } from "vitest";
import { app } from "../workers/api/src/index";
import type { ApiWorkerEnv } from "../workers/api/src/env";

/** modparks-api の OAuth 提供側のうち、DB に触れずに決まる振る舞い */
const ORIGIN = "https://modparks.pitan76.net";
const env = { NEXT_PUBLIC_APP_URL: ORIGIN, AUTH_SECRET: "x".repeat(40) } as unknown as ApiWorkerEnv;

const call = (method: string, path: string) => app.request(`${ORIGIN}${path}`, { method }, env);

describe("OAuth 提供側", () => {
  it.each(["/.well-known/openid-configuration", "/.well-known/oauth-authorization-server", "/api/oauth/metadata"])("%s はメタデータを返す", async (path) => {
    const res = await call("GET", path);
    const body = await res.json() as { token_endpoint: string };

    expect(res.status).toBe(200);
    expect(body.token_endpoint).toMatch(/\/api\/oauth\/token$/);
  });

  it("署名鍵の公開部分だけを JWKS に載せる", async () => {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
    const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.privateKey)), kid: "k1" };
    const res = await app.request(`${ORIGIN}/api/oauth/jwks`, {}, { ...env, OAUTH_ID_TOKEN_KEY: JSON.stringify(jwk) });
    const { keys } = await res.json() as { keys: Record<string, unknown>[] };

    expect(keys[0].kid).toBe("k1");
    expect(keys[0].d).toBeUndefined();
  });

  it.each([["GET", "/api/oauth/token"], ["POST", "/api/oauth/jwks"], ["DELETE", "/api/oauth/revoke"]])("%s %s は 405", async (method, path) => {
    expect((await call(method, path)).status).toBe(405);
  });
});

describe("ログイン画面の補助", () => {
  it("メールが無ければ 400", async () => {
    const res = await app.request(`${ORIGIN}/api/auth/check-2fa`, { method: "POST", body: "{}", headers: { "content-type": "application/json" } }, env);

    expect(res.status).toBe(400);
  });

  it.each(["/api/auth/check-2fa", "/api/auth/passkey/authenticate"])("GET %s は 405", async (path) => {
    expect((await call("GET", path)).status).toBe(405);
  });
});
