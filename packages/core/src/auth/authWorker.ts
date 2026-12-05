/**
 * modparks-auth Worker（bcrypt・TOTP・WebAuthn のサイドカー）のクライアント。
 *
 * Service Binding は呼び出し側が env から取り出して渡す。本体と modparks-api の両方から使う。
 */

/** Service Binding に POST し、JSON を返す。サイドカー側のエラーは例外として伝える */
export async function callAuthWorker<T>(auth: Fetcher, path: string, body: unknown): Promise<T> {
  const res = await auth.fetch(`https://modparks-auth${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const payload = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(payload.error || `auth worker returned ${res.status}`);

  return payload;
}

/** 平文パスワードと bcrypt ハッシュを比較する */
export async function comparePassword(auth: Fetcher, password: string, hash: string): Promise<boolean> {
  return (await callAuthWorker<{ match: boolean }>(auth, "/bcrypt-compare", { password, hash })).match;
}

/** TOTP トークンを検証する。有効なら true */
export async function validateTotpToken(auth: Fetcher, secret: string, token: string, window = 1): Promise<boolean> {
  return (await callAuthWorker<{ valid: boolean }>(auth, "/totp-validate", { secret, token, window })).valid;
}
