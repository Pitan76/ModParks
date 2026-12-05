import { eq, or } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { users, userProfiles, rateLimits } from "@modparks/core/db/schema";
import { comparePassword } from "@modparks/core/auth/authWorker";
import { deactivateChreeId } from "@modparks/core/chreeid/lifecycle";
import { isBlockedEmailDomain } from "@modparks/core/validations";
import { loadUser, verifyIdentity, type SecurityDeps } from "@modparks/core/settings/securityContext";

/**
 * ユーザー名・メールアドレスの変更と、退会・無効化。
 * Next の Server Action と modparks-api の両方から呼ぶ。戻り値は移設前の Server Action と同じ形。
 */

/** ユーザー名を変えられる間隔。URL が頻繁に変わると共有されたリンクが切れるため */
const USERNAME_CHANGE_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;

export async function changeUsername(db: Database, userId: string, newId: string) {
  if (!/^[a-zA-Z0-9-_]+$/.test(newId)) return { error: "errorIdFormat" };

  // 旧ユーザー名も予約扱いにする。転送中の URL を別人に取られないように
  const existing = await db.select().from(userProfiles).where(or(eq(userProfiles.username, newId), eq(userProfiles.previousUsername, newId))).get();
  if (existing) return { error: "errorIdTaken" };

  const rateLimitId = `username_change:${userId}`;
  const now = Date.now();
  const record = await db.select().from(rateLimits).where(eq(rateLimits.id, rateLimitId)).get();
  if (record && record.expiresAt.getTime() > now) return { error: "errorRateLimit" };

  const expiresAt = new Date(now + USERNAME_CHANGE_INTERVAL_MS);
  if (record) await db.update(rateLimits).set({ expiresAt }).where(eq(rateLimits.id, rateLimitId));
  else await db.insert(rateLimits).values({ id: rateLimitId, expiresAt });

  const current = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).get();
  await db.update(userProfiles).set({ username: newId, previousUsername: current?.username || null }).where(eq(userProfiles.userId, userId));

  return { success: true };
}

/**
 * メールアドレスを変える。乗っ取り後の締め出しを防ぐため、パスワードでの本人確認を必須にする。
 * @param blockedEmailDomains 管理画面で設定した使い捨てメールのドメイン一覧
 */
export async function changeEmail(deps: SecurityDeps, userId: string, newEmail: string, password: string | undefined, blockedEmailDomains: string) {
  const user = await loadUser(deps.db, userId);
  if (!user?.passwordHash) return { error: "errorSetPasswordFirst" };
  if (!password || !(await comparePassword(deps.auth, password, user.passwordHash))) return { error: "errorWrongPassword" };

  const existing = await deps.db.select().from(users).where(eq(users.email, newEmail)).get();
  if (existing) return { error: "errorEmailTaken" };
  if (isBlockedEmailDomain(newEmail, blockedEmailDomains)) return { error: "errorDisposableEmail" };

  await deps.db.update(users).set({ email: newEmail }).where(eq(users.id, userId));
  return { success: true };
}

/**
 * 退会（論理削除）。メール・GitHub ID・ユーザー名をずらし、同じ値で新しく登録できるようにする。
 */
export async function deleteAccount(deps: SecurityDeps, userId: string, passwordOrToken: string | undefined) {
  const user = await loadUser(deps.db, userId);
  if (!user) return { success: false };
  const denied = await verifyIdentity(deps, user, passwordOrToken);
  if (denied) return { error: denied };

  await softDeleteUser(deps.db, user, Date.now());
  await deactivateChreeId(deps.chreeId, userId);

  return { success: true };
}

/** 自己無効化。データは残し、ログインだけを止める */
export async function deactivateAccount(deps: SecurityDeps, userId: string, passwordOrToken: string | undefined) {
  const user = await loadUser(deps.db, userId);
  if (!user) return { success: false };
  const denied = await verifyIdentity(deps, user, passwordOrToken);
  if (denied) return { error: denied };

  await deps.db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, userId));
  return { success: true };
}

/**
 * 利用者を論理削除する。メール・GitHub ID・ユーザー名をずらし、同じ値で新しく登録できるようにする。
 * 本人確認は呼び出し側で済ませる。ChreeID の退会による削除依頼からも呼ぶ。
 */
export async function softDeleteUser(db: Database, user: { id: string; email: string | null; githubId: string | null }, at: number): Promise<void> {
  await db.update(users).set({
    deletedAt: new Date(at),
    email: user.email ? `deleted_${at}_${user.email}` : null,
    githubId: user.githubId ? `deleted_${at}_${user.githubId}` : null,
  }).where(eq(users.id, user.id));

  const profile = await db.select().from(userProfiles).where(eq(userProfiles.userId, user.id)).get();
  if (profile) await db.update(userProfiles).set({ username: `deleted_${at}_${profile.username}` }).where(eq(userProfiles.userId, user.id));
}
