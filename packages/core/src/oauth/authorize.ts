import type { Database } from "@modparks/core/db/client";
import { validateAuthorizeRequest } from "@modparks/core/oauth/authorizeRequest";
import { findCoveringGrant } from "@modparks/core/oauth/grants";
import { issueAuthCode } from "@modparks/core/oauth/tokens";
import { redirectError, tokenError } from "@modparks/core/oauth/errors";
import { formatScope } from "@modparks/core/oauth/scopes";

/**
 * 認可エンドポイント（RFC 6749 4.1）。
 * 未ログインならログインへ、同意が未取得なら同意画面へ送り、
 * 同意済みならそのまま認可コードを発行して redirect_uri に戻す。
 * @param userId ログイン中の利用者。未ログインなら null
 */
export async function authorizeResponse(db: Database, request: Request, userId: string | null): Promise<Response> {
  const url = new URL(request.url);
  const validated = await validateAuthorizeRequest(db, url.searchParams);
  if (!validated.ok) {
    const { failure } = validated;
    if (failure.kind === "fatal") return tokenError(failure.error, failure.description);
    return redirectError(failure.redirectUri, failure.error, failure.state, failure.description);
  }

  const { client, params, scopes } = validated.value;
  if (!userId) {
    if (params.prompt === "none") return redirectError(params.redirectUri, "access_denied", params.state, "Login required");
    const callback = `${url.pathname}${url.search}`;
    return Response.redirect(new URL(`/login?callbackUrl=${encodeURIComponent(callback)}`, url.origin).toString(), 307);
  }

  const grant = params.prompt === "consent" ? null : await findCoveringGrant(db, userId, client.id, scopes);
  if (!grant) {
    if (params.prompt === "none") return redirectError(params.redirectUri, "access_denied", params.state, "Consent required");
    return Response.redirect(new URL(`/oauth/consent${url.search}`, url.origin).toString(), 307);
  }

  const code = await issueAuthCode(db, {
    clientId: client.id,
    userId,
    scopes,
    redirectUri: params.redirectUri,
    nonce: params.nonce,
    codeChallenge: params.codeChallenge,
    codeChallengeMethod: params.codeChallenge ? "S256" : null,
  });

  const target = new URL(params.redirectUri);
  target.searchParams.set("code", code);
  if (params.state) target.searchParams.set("state", params.state);
  // 同意済みの再認可でもスコープを返しておくと、クライアント側が差分を検知しやすい
  target.searchParams.set("scope", formatScope(scopes));
  return Response.redirect(target.toString(), 307);
}
