import type { Database } from "@modparks/core/db/client";
import { validateAuthorizeRequest } from "@modparks/core/oauth/authorizeRequest";
import { saveGrant } from "@modparks/core/oauth/grants";
import { issueAuthCode } from "@modparks/core/oauth/tokens";

/** 同意画面の操作。リダイレクトは画面側で行うため、戻り先 URL を返すだけにする */
export type ConsentResult = { success: true; redirectTo: string } | { success: false; error: string };

/** 「許可する」。同意を保存し、認可コードを付けた戻り先を返す */
export async function approveAuthorization(db: Database, userId: string, rawQuery: string): Promise<ConsentResult> {
  const validated = await validateAuthorizeRequest(db, new URLSearchParams(rawQuery));
  if (!validated.ok) return { success: false, error: validated.failure.error };

  const { client, params, scopes } = validated.value;
  await saveGrant(db, userId, client.id, scopes);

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
  target.searchParams.set("scope", scopes.join(" "));
  return { success: true, redirectTo: target.toString() };
}

/** 「拒否する」。access_denied を付けてクライアントへ戻す。誰が拒否しても結果は同じなのでログインは問わない */
export async function denyAuthorization(db: Database, rawQuery: string): Promise<ConsentResult> {
  const validated = await validateAuthorizeRequest(db, new URLSearchParams(rawQuery));
  if (!validated.ok) return { success: false, error: validated.failure.error };

  const target = new URL(validated.value.params.redirectUri);
  target.searchParams.set("error", "access_denied");
  if (validated.value.params.state) target.searchParams.set("state", validated.value.params.state);
  return { success: true, redirectTo: target.toString() };
}
