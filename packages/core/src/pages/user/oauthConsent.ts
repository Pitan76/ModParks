import { validateAuthorizeRequest } from "@modparks/core/oauth/authorizeRequest";
import type { UserPageContext } from "./context";

/**
 * OAuth 同意画面。認可要求（ページの URL のクエリ）を検証し、承認の前にクライアントの情報を見せる。
 * 承認時にも要求を検証し直すため、ここでの結果は表示だけに使う。
 */
export async function oauthConsentPage({ db, query }: UserPageContext) {
  const validated = await validateAuthorizeRequest(db, query);
  if (!validated.ok) return { ok: false as const, description: validated.failure.description };
  const { client, scopes } = validated.value;
  return {
    ok: true as const, scopes,
    client: { name: client.name, description: client.description, logoUrl: client.logoUrl, homepageUrl: client.homepageUrl, isTrusted: client.isTrusted },
  };
}
