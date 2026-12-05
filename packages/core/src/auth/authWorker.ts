/**
 * modparks-auth Worker（bcrypt・TOTP・WebAuthn のサイドカー）のクライアント。
 *
 * Service Binding は呼び出し側が env から取り出して渡す。本体と modparks-api の両方から使う。
 */
import type {
  RegistrationOptionsRequest,
  RegistrationOptionsResult,
  VerifyRegistrationRequest,
  VerifyRegistrationResult,
  TotpProvisionResult,
  AuthenticationOptionsRequest,
  AuthenticationOptionsResult,
  VerifyAuthenticationRequest,
  VerifyAuthenticationResult,
} from "../../../../workers/auth/src/types";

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

/** パスワードを bcrypt でハッシュ化する。rounds は Workers の CPU 上限を踏まえて呼び出し側で決める */
export async function hashPassword(auth: Fetcher, password: string, rounds = 8): Promise<string> {
  return (await callAuthWorker<{ hash: string }>(auth, "/bcrypt-hash", { password, rounds })).hash;
}

/** TOTP のシークレット（base32）と、認証アプリ登録用の otpauth URI を作る */
export function provisionTotp(auth: Fetcher, label: string): Promise<TotpProvisionResult> {
  return callAuthWorker<TotpProvisionResult>(auth, "/totp-provision", { label });
}

/** パスキー登録用の PublicKeyCredentialCreationOptions を作る */
export function generateRegistrationOptions(auth: Fetcher, req: RegistrationOptionsRequest): Promise<RegistrationOptionsResult> {
  return callAuthWorker<RegistrationOptionsResult>(auth, "/registration-options", req);
}

/** パスキー登録レスポンスを検証する（credentialID・publicKey は base64url で返る） */
export function verifyRegistration(auth: Fetcher, req: VerifyRegistrationRequest): Promise<VerifyRegistrationResult> {
  return callAuthWorker<VerifyRegistrationResult>(auth, "/verify-registration", req);
}

/** パスキーログイン用の PublicKeyCredentialRequestOptions を作る */
export function generateAuthenticationOptions(auth: Fetcher, req: AuthenticationOptionsRequest): Promise<AuthenticationOptionsResult> {
  return callAuthWorker<AuthenticationOptionsResult>(auth, "/authentication-options", req);
}

/** パスキーのログインアサーションを検証する */
export function verifyAuthentication(auth: Fetcher, req: VerifyAuthenticationRequest): Promise<VerifyAuthenticationResult> {
  return callAuthWorker<VerifyAuthenticationResult>(auth, "/verify-authentication", req);
}
