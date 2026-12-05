import type { Database } from "@modparks/core/db/client";
import type { OAuthClient } from "@modparks/core/db/schema";
import { authenticateClient, findClient, readClientCredentials } from "@modparks/core/oauth/clients";
import { bearerError, tokenError } from "@modparks/core/oauth/errors";
import { consumeAuthCode, issueTokens, revokeToken, rotateRefreshToken, type IssuedTokens } from "@modparks/core/oauth/tokens";
import { verifyPkceS256 } from "@modparks/core/oauth/crypto";
import { issueIdToken, getPublicJwks } from "@modparks/core/oauth/idToken";
import { buildUserClaims } from "@modparks/core/oauth/userClaims";
import { requireBearerScope } from "@modparks/core/oauth/bearer";
import { buildAuthorizationServerMetadata } from "@modparks/core/oauth/metadata";

/**
 * OAuth 提供側のうち、セッションに依らないエンドポイント群（token / revoke / userinfo / jwks / metadata）。
 * Next のルートと modparks-api の両方から呼ぶ。応答は移設前と同じ。
 */
export type OAuthEndpointContext = {
  db: Database;
  /** ES256 秘密鍵 JWK の JSON。未設定なら id_token を付けずに続行する */
  idTokenKey: string | undefined;
};

const PUBLIC_CACHE = { "Cache-Control": "public, max-age=3600" };

export function metadataResponse(): Response {
  return Response.json(buildAuthorizationServerMetadata(), { headers: PUBLIC_CACHE });
}

export function jwksResponse(idTokenKey: string | undefined): Response {
  return Response.json(getPublicJwks(idTokenKey), { headers: PUBLIC_CACHE });
}

export async function userinfoResponse(db: Database, request: Request): Promise<Response> {
  const auth = await requireBearerScope(db, request, "profile:read");
  if (!auth.ok) return auth.response;

  const claims = await buildUserClaims(db, auth.token.userId, auth.token.scopes);
  if (!claims) return bearerError("invalid_token", "User not found");

  return Response.json(claims, { headers: { "Cache-Control": "no-store" } });
}

/** クライアント認証まで済ませる。失敗時は返すべき応答 */
async function authenticatedClient(db: Database, request: Request, form: URLSearchParams): Promise<OAuthClient | Response> {
  const { clientId, clientSecret } = readClientCredentials(request, form);
  const client = await findClient(db, clientId);
  if (!client) return tokenError("invalid_client", "Unknown or disabled client_id");
  if (!(await authenticateClient(client, clientSecret))) return tokenError("invalid_client", "Client authentication failed");
  return client;
}

/** RFC 7009。存在しないトークンでも 200 を返すのが仕様なので、成否は呼び出し元に伝えない */
export async function revokeResponse(db: Database, request: Request): Promise<Response> {
  const form = new URLSearchParams(await request.text());
  const client = await authenticatedClient(db, request, form);
  if (client instanceof Response) return client;

  const token = form.get("token");
  if (!token) return tokenError("invalid_request", "token is required");

  await revokeToken(db, token, client.id);
  return new Response(null, { status: 200 });
}

/** RFC 6749 4.1.3 / 6。authorization_code と refresh_token の2種類だけを受け付ける */
export async function tokenEndpointResponse(ctx: OAuthEndpointContext, request: Request): Promise<Response> {
  const form = new URLSearchParams(await request.text());
  const client = await authenticatedClient(ctx.db, request, form);
  if (client instanceof Response) return client;

  const grantType = form.get("grant_type");
  if (grantType === "authorization_code") return handleAuthorizationCode(ctx, client, form);
  if (grantType === "refresh_token") return handleRefreshToken(ctx, client, form);

  return tokenError("unsupported_grant_type", `Unsupported grant_type: ${grantType ?? "(missing)"}`);
}

async function handleAuthorizationCode(ctx: OAuthEndpointContext, client: OAuthClient, form: URLSearchParams) {
  const code = form.get("code");
  const redirectUri = form.get("redirect_uri");
  if (!code || !redirectUri) return tokenError("invalid_request", "code and redirect_uri are required");

  const record = await consumeAuthCode(ctx.db, code);
  if (!record) return tokenError("invalid_grant", "Authorization code is invalid, expired, or already used");
  if (record.clientId !== client.id) return tokenError("invalid_grant", "Authorization code was issued to another client");
  if (record.redirectUri !== redirectUri) return tokenError("invalid_grant", "redirect_uri does not match the authorization request");

  const pkceError = await verifyPkce(record.codeChallenge, form.get("code_verifier"));
  if (pkceError) return tokenError("invalid_grant", pkceError);

  const scopes = record.scope.split(" ");
  const issued = await issueTokens(ctx.db, { clientId: client.id, userId: record.userId, scopes });

  return tokenResponse(ctx, issued, { userId: record.userId, clientId: client.id, scopes, nonce: record.nonce });
}

async function handleRefreshToken(ctx: OAuthEndpointContext, client: OAuthClient, form: URLSearchParams) {
  const refreshToken = form.get("refresh_token");
  if (!refreshToken) return tokenError("invalid_request", "refresh_token is required");

  const issued = await rotateRefreshToken(ctx.db, refreshToken, client.id);
  if (!issued) return tokenError("invalid_grant", "Refresh token is invalid, expired, or already used");

  return tokenResponse(ctx, issued, null);
}

/** code_challenge が保存されていれば code_verifier の提示を必須にする */
async function verifyPkce(challenge: string | null, verifier: string | null): Promise<string | null> {
  if (!challenge) return null;
  if (!verifier) return "code_verifier is required";
  if (await verifyPkceS256(verifier, challenge)) return null;
  return "code_verifier does not match code_challenge";
}

type IdTokenContext = { userId: string; clientId: string; scopes: string[]; nonce: string | null };

/** 署名鍵が未設定でも OAuth のトークン自体は返せるよう、id_token の失敗は握って続行する */
async function buildIdToken(ctx: OAuthEndpointContext, idCtx: IdTokenContext): Promise<string | null> {
  const claims = await buildUserClaims(ctx.db, idCtx.userId, idCtx.scopes);
  if (!claims) return null;
  try {
    return await issueIdToken(ctx.idTokenKey, { ...claims, aud: idCtx.clientId, ...(idCtx.nonce ? { nonce: idCtx.nonce } : {}) });
  } catch (e) {
    console.error("Failed to issue id_token:", e);
    return null;
  }
}

async function tokenResponse(ctx: OAuthEndpointContext, issued: IssuedTokens, idCtx: IdTokenContext | null) {
  const body: Record<string, unknown> = {
    access_token: issued.accessToken,
    token_type: "Bearer",
    expires_in: issued.expiresIn,
    refresh_token: issued.refreshToken,
    scope: issued.scope,
  };

  if (idCtx?.scopes.includes("openid")) {
    const idToken = await buildIdToken(ctx, idCtx);
    if (idToken) body.id_token = idToken;
  }

  return Response.json(body, { headers: { "Cache-Control": "no-store", Pragma: "no-cache" } });
}
