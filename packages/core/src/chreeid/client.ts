/**
 * ChreeID のサーバ間 API（`/api/v1/service-accounts/...`）を呼ぶための薄い層。
 *
 * ログインに使う OIDC クライアントと同じ ID・シークレットで呼ぶ。ChreeID 側でそのクライアントに
 * `can_provision` を付けておかないと 403 になる。設定は呼び出し側が環境から取って渡す。
 */

/** ログイン経路からも呼ぶので短くする */
const TIMEOUT_MS = 5000;

export type ChreeIdConfig = { issuer: string; clientId: string; clientSecret: string };

export interface ChreeIdResponse {
  status: number;
  data: Record<string, unknown>;
}

/**
 * 環境の値から設定を作る。
 * @returns ISSUER・ID・SECRET のどれかが欠けていれば null（連携しない）
 */
export function chreeIdConfigFrom(env: { AUTH_CHREEID_ISSUER?: string; AUTH_CHREEID_ID?: string; AUTH_CHREEID_SECRET?: string }): ChreeIdConfig | null {
  if (!env.AUTH_CHREEID_ISSUER || !env.AUTH_CHREEID_ID || !env.AUTH_CHREEID_SECRET) return null;

  return { issuer: env.AUTH_CHREEID_ISSUER.replace(/\/+$/, ""), clientId: env.AUTH_CHREEID_ID, clientSecret: env.AUTH_CHREEID_SECRET };
}

/** ModParks の利用者に対応する、ChreeID 上のサービスアカウントのパス */
export function serviceAccountPath(userId: string): string {
  return `/api/v1/service-accounts/${encodeURIComponent(userId)}`;
}

/**
 * ChreeID のサーバ間 API を呼ぶ。
 *
 * クライアント認証は Basic で送る。GET は本文を持てず、秘密をクエリに載せるとアクセスログに残るため。
 * 本文を持てるメソッドでは、Authorization を落とす中継に備えてフォーム値でも送る。
 * @throws Error ChreeID に到達できなかった
 */
export async function sendToChreeId(config: ChreeIdConfig, method: string, path: string, params: Record<string, string> = {}): Promise<ChreeIdResponse> {
  const { clientId, clientSecret } = config;
  const init: RequestInit = {
    method,
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  };
  if (method !== "GET") init.body = new URLSearchParams({ ...params, client_id: clientId, client_secret: clientSecret }).toString();

  let res: Response;
  try {
    res = await fetch(config.issuer + path, init);
  } catch (e: unknown) {
    throw new Error(`ChreeID unreachable: ${method} ${path}`, { cause: e });
  }

  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data && typeof data === "object" ? data as Record<string, unknown> : {} };
}
