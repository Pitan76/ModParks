import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { users } from "@modparks/core/db/schema";
import { validateTotpToken } from "@modparks/core/auth/authWorker";

/**
 * 影響が大きく取り消しの効かない管理操作の前に、TOTP で本人を確かめ直す。
 * 2要素認証が未設定の管理者は実行できない（設定を促す）。
 * @throws Error TWO_FACTOR_REQUIRED / INVALID_CODE（画面がこの文字列で分岐する）
 */
export async function requireTotp(db: Database, auth: Fetcher, userId: string, totpToken: string): Promise<void> {
  const user = await db.select({ twoFactorEnabled: users.twoFactorEnabled, twoFactorSecret: users.twoFactorSecret }).from(users).where(eq(users.id, userId)).get();
  if (!user?.twoFactorEnabled || !user.twoFactorSecret) throw new Error("TWO_FACTOR_REQUIRED");
  if (!totpToken) throw new Error("INVALID_CODE");
  if (!(await validateTotpToken(auth, user.twoFactorSecret, totpToken))) throw new Error("INVALID_CODE");
}
