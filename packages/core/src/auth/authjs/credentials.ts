import { eq } from "drizzle-orm";
import { CredentialsSignin } from "@auth/core/errors";
import type { AuthenticationResponseJSON } from "@simplewebauthn/types";
import { authenticators, users, userProfiles } from "@modparks/core/db/schema";
import { checkRateLimit } from "@modparks/core/rate-limit";
import { comparePassword, validateTotpToken, verifyAuthentication } from "@modparks/core/auth/authWorker";
import { isTrustedDevice } from "@modparks/core/auth/trustedDevice";
import type { AuthDeps } from "./deps";

/** パスワード・パスキーでのサインイン判定。Auth.js の Credentials プロバイダの authorize から呼ぶ */

class TwoFactorRequiredError extends CredentialsSignin { code = "2FA_REQUIRED"; }
class InvalidTwoFactorError extends CredentialsSignin { code = "INVALID_2FA_TOKEN"; }

type ProfileRow = { username: string | null; displayName: string | null; avatarUrl: string | null } | null;
type UserRow = typeof users.$inferSelect;

/** Auth.js に返すユーザー。jwt コールバックがこの追加項目をトークンへ写す */
function toAuthUser(user: UserRow, profile: ProfileRow) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    username: profile?.username ?? undefined,
    displayName: profile?.displayName ?? undefined,
    avatarUrl: profile?.avatarUrl ?? undefined,
    role: user.role,
  };
}

async function limitOrThrow(deps: AuthDeps, action: string, limit: number) {
  const { clientIp } = await deps.request();
  const res = await checkRateLimit(deps.db, action, limit, 5 * 60 * 1000, undefined, clientIp);
  if (!res.success) throw new Error("TOO_MANY_REQUESTS");
}

function loadUserByEmail(deps: AuthDeps, email: string) {
  return deps.db.select().from(users).leftJoin(userProfiles, eq(users.id, userProfiles.userId)).where(eq(users.email, email)).get();
}

/** 記憶済みのブラウザなら 2FA を省く */
async function checkTwoFactor(deps: AuthDeps, user: UserRow, token: unknown) {
  if (!user.twoFactorEnabled) return;
  const { trustedDeviceToken } = await deps.request();
  if (await isTrustedDevice(deps.db, user.id, trustedDeviceToken)) return;

  if (typeof token !== "string" || !token || token === "undefined") throw new TwoFactorRequiredError();
  if (!(await validateTotpToken(await deps.authWorker(), user.twoFactorSecret as string, token))) throw new InvalidTwoFactorError();
}

export async function authorizePassword(deps: AuthDeps, credentials: Partial<Record<string, unknown>>) {
  const { email, password, token } = credentials;
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) return null;

  await limitOrThrow(deps, "login", 10);

  const record = await loadUserByEmail(deps, email);
  const user = record?.users;
  if (!record || !user?.passwordHash || user.deletedAt || user.suspendedAt) return null;
  if (!(await comparePassword(await deps.authWorker(), password, user.passwordHash))) return null;

  await checkTwoFactor(deps, user, token);
  return toAuthUser(user, record.user_profiles);
}

/** アサーションを検証し、署名した利用者の ID を返す。チャレンジは options 発行時に Cookie へ置いたもの */
async function verifyAssertion(deps: AuthDeps, response: AuthenticationResponseJSON): Promise<string | null> {
  const { rp, challenge } = await deps.request();
  const expectedChallenge = await challenge.get();
  if (!expectedChallenge) return null;

  const auth = await deps.db.select().from(authenticators).where(eq(authenticators.credentialID, response.id)).get();
  if (!auth) return null;

  const verification = await verifyAuthentication(await deps.authWorker(), {
    response,
    expectedChallenge,
    expectedOrigin: rp.origin,
    expectedRPID: rp.rpId,
    authenticator: { credentialID: auth.credentialID, credentialPublicKey: auth.credentialPublicKey, counter: auth.counter, transports: auth.transports ? JSON.parse(auth.transports) : undefined },
  });
  await challenge.clear();
  if (!verification.verified) return null;

  await deps.db.update(authenticators).set({ counter: verification.newCounter }).where(eq(authenticators.credentialID, auth.credentialID));
  return auth.userId;
}

/** 本文は JSON 文字列のアサーション */
export async function authorizePasskey(deps: AuthDeps, credentials: Partial<Record<string, unknown>>) {
  if (typeof credentials.response !== "string" || !credentials.response) return null;
  await limitOrThrow(deps, "passkey-login", 20);

  const userId = await verifyAssertion(deps, JSON.parse(credentials.response) as AuthenticationResponseJSON);
  if (!userId) return null;

  const record = await deps.db.select().from(users).leftJoin(userProfiles, eq(users.id, userProfiles.userId)).where(eq(users.id, userId)).get();
  if (!record?.users || record.users.deletedAt || record.users.suspendedAt) return null;
  return toAuthUser(record.users, record.user_profiles);
}
