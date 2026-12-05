import { eq } from "drizzle-orm";
import { users, userProfiles, trustedDevices } from "@modparks/core/db/schema";
import { comparePassword, hashPassword, provisionTotp, validateTotpToken } from "@modparks/core/auth/authWorker";
import { syncChreeIdPassword } from "@modparks/core/chreeid/lifecycle";
import { loadUser, type SecurityDeps } from "@modparks/core/settings/securityContext";

/**
 * パスワードの変更と二段階認証（TOTP）の設定。
 * Next の Server Action と modparks-api の両方から呼ぶ。戻り値は移設前の Server Action と同じ形。
 */

/** bcrypt の強度。Workers の CPU 上限に収まる値にしている */
const BCRYPT_ROUNDS = 8;

export async function changePassword(deps: SecurityDeps, userId: string, oldPass: string, newPass: string, totpToken?: string) {
  const user = await loadUser(deps.db, userId);
  if (user?.passwordHash && !(await comparePassword(deps.auth, oldPass, user.passwordHash))) return { error: "errorWrongPassword" };

  if (user?.twoFactorEnabled && user.twoFactorSecret) {
    if (!totpToken || !(await validateTotpToken(deps.auth, user.twoFactorSecret, totpToken))) return { error: "INVALID_CODE" };
  }

  const hashed = await hashPassword(deps.auth, newPass, BCRYPT_ROUNDS);
  await deps.db.update(users).set({ passwordHash: hashed }).where(eq(users.id, userId));
  await syncChreeIdPassword(deps.chreeId, userId, hashed);

  return { success: true };
}

/** 認証アプリに表示される名前。セッションではなく DB から取る（変更が即座に反映されるように） */
async function totpLabel(deps: SecurityDeps, userId: string) {
  const row = await deps.db.select({ email: users.email, username: userProfiles.username })
    .from(users).leftJoin(userProfiles, eq(userProfiles.userId, users.id)).where(eq(users.id, userId)).get();

  return row?.email || row?.username || "User";
}

/** シークレットを発行して保存する。有効化は verifyAndEnableTotp でコードを確かめてから行う */
export async function generateTotpSecret(deps: SecurityDeps, userId: string) {
  const { base32, uri } = await provisionTotp(deps.auth, await totpLabel(deps, userId));
  await deps.db.update(users).set({ twoFactorSecret: base32 }).where(eq(users.id, userId));

  return { uri };
}

/** @param allowAttempt レート制限の判定。総当たりを防ぐため呼び出し側の IP で数える */
export async function verifyAndEnableTotp(deps: SecurityDeps, userId: string, token: string, allowAttempt: () => Promise<boolean>) {
  if (!(await allowAttempt())) return { error: "TOO_MANY_REQUESTS" };

  const user = await loadUser(deps.db, userId);
  if (!user?.twoFactorSecret) return { error: "NO_SETUP" };
  if (!(await validateTotpToken(deps.auth, user.twoFactorSecret, token))) return { error: "INVALID_CODE" };

  await deps.db.update(users).set({ twoFactorEnabled: true }).where(eq(users.id, userId));
  return { success: true };
}

export async function disableTotp(deps: SecurityDeps, userId: string, passwordOrToken: string) {
  const user = await loadUser(deps.db, userId);
  if (!user?.twoFactorEnabled) return { success: true };

  let authorized = user.passwordHash ? await comparePassword(deps.auth, passwordOrToken, user.passwordHash) : false;
  if (!authorized && user.twoFactorSecret) authorized = await validateTotpToken(deps.auth, user.twoFactorSecret, passwordOrToken);
  if (!authorized) return { error: "UNAUTHORIZED" };

  await deps.db.update(users).set({ twoFactorEnabled: false, twoFactorSecret: null }).where(eq(users.id, userId));
  // 二段階認証を切った以上、記憶済みブラウザの登録も残す意味がない
  await deps.db.delete(trustedDevices).where(eq(trustedDevices.userId, userId)).run();

  return { success: true };
}
