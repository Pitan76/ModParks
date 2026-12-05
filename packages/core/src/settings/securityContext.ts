import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { users } from "@modparks/core/db/schema";
import { comparePassword, validateTotpToken } from "@modparks/core/auth/authWorker";
import type { ChreeIdConfig } from "@modparks/core/chreeid/client";

/**
 * 本人確認を伴う設定操作（パスワード・二段階認証・メール・退会）に要る部品。
 * bcrypt と TOTP は認証サイドカー（modparks-auth）で計算するため、その Service Binding を受け取る。
 */
export type SecurityDeps = {
  db: Database;
  auth: Fetcher;
  /** 未設定なら null。ChreeID への同期を行わない */
  chreeId: ChreeIdConfig | null;
};

export type SecurityUser = typeof users.$inferSelect;

export async function loadUser(db: Database, userId: string): Promise<SecurityUser | undefined> {
  return db.select().from(users).where(eq(users.id, userId)).get();
}

/**
 * 退会・無効化の前の本人確認。パスワードがあればパスワード、二段階認証があればそのコードでも通す。
 * @returns 拒否するときの理由。通すなら null
 */
export async function verifyIdentity(deps: SecurityDeps, user: SecurityUser, passwordOrToken: string | undefined): Promise<string | null> {
  let authorized = false;
  if (user.passwordHash) {
    if (!passwordOrToken) return "errorWrongPassword";
    authorized = await comparePassword(deps.auth, passwordOrToken, user.passwordHash);
  } else if (!user.twoFactorEnabled) {
    return "errorSetPasswordFirst";
  }

  if (!authorized && user.twoFactorSecret && passwordOrToken) authorized = await validateTotpToken(deps.auth, user.twoFactorSecret, passwordOrToken);
  if ((user.passwordHash || user.twoFactorEnabled) && !authorized) return "UNAUTHORIZED";

  return null;
}
