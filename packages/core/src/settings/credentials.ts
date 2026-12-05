import { and, eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { users, apiKeys, accounts, authenticators } from "@modparks/core/db/schema";
import { recordDeletion } from "@modparks/core/backup/tombstone";

/**
 * API キーの発行・削除と、外部ログイン（OAuth）の連携解除。
 * Next の Server Action と modparks-api の両方から呼ぶ。戻り値は移設前の Server Action と同じ形。
 */

async function sha256Hex(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));

  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 生のキーは発行時にしか返さない。保存するのはハッシュだけ */
export async function generateApiKey(db: Database, userId: string, name: string) {
  const rawKey = "mp_" + crypto.randomUUID().replace(/-/g, "");
  await db.insert(apiKeys).values({ key: await sha256Hex(rawKey), name, userId });

  return { success: true, key: rawKey };
}

export async function deleteApiKey(db: Database, userId: string, id: string) {
  await db.delete(apiKeys).where(and(eq(apiKeys.id, id), eq(apiKeys.userId, userId)));
  await recordDeletion(db, "api_keys", id);

  return { success: true };
}

export type OAuthProvider = "github" | "google";

export function isOAuthProvider(value: unknown): value is OAuthProvider {
  return value === "github" || value === "google";
}

/**
 * 指定したプロバイダーとの連携を解除する。
 * 解除するとログイン手段が一つも残らない場合は、締め出しを防ぐため拒否する。
 */
export async function disconnectOAuthProvider(db: Database, userId: string, provider: OAuthProvider): Promise<{ success: boolean; error?: "NOT_CONNECTED" | "LAST_LOGIN_METHOD" }> {
  const [user, userAccounts, passkeys] = await Promise.all([
    db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, userId)).get(),
    db.select({ provider: accounts.provider }).from(accounts).where(eq(accounts.userId, userId)),
    db.select({ credentialID: authenticators.credentialID }).from(authenticators).where(eq(authenticators.userId, userId)),
  ]);
  if (!userAccounts.some((acc: { provider: string }) => acc.provider === provider)) return { success: false, error: "NOT_CONNECTED" };

  const remainingMethods = (user?.passwordHash ? 1 : 0)
    + userAccounts.filter((acc: { provider: string }) => acc.provider !== provider).length
    + passkeys.length;
  if (remainingMethods === 0) return { success: false, error: "LAST_LOGIN_METHOD" };

  await db.delete(accounts).where(and(eq(accounts.userId, userId), eq(accounts.provider, provider)));
  return { success: true };
}
