import { eq } from "drizzle-orm";
import { settingsAudit, users } from "@modparks/core/db/schema";
import type { AdminContext } from "@modparks/core/admin/context";
import { type CloudflareApiConfig, PROTECTED_SECRETS, deleteWorkerSecret, listWorkerSecrets, putWorkerSecret } from "@modparks/core/admin/cloudflareSecrets";

/**
 * 管理画面の Worker シークレット操作。戻り値は移設前の Server Action と同じ。
 * TOTP の確認は呼び出し側（ルート）で済ませてから呼ぶ。
 */
export type SecretEntry = { name: string; editable: boolean };
type Done = { success: true } | { error: string };

export const CLOUDFLARE_NOT_CONFIGURED = "CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN / CLOUDFLARE_SCRIPT_NAME is not configured";

const SECRET_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * 監査ログは users への外部キーを持たない（復元時のカスケード削除を避けるため）ので、
 * 操作時点のメールアドレスを控えておく。
 */
export async function auditEmail({ db, adminId }: AdminContext): Promise<string | undefined> {
  const row = await db.select({ email: users.email }).from(users).where(eq(users.id, adminId)).get();
  return row?.email ?? undefined;
}

/** 値は監査ログにも残さない。newValue は削除の区別にだけ使う */
async function auditSecret(admin: AdminContext, key: string, newValue: string | null) {
  await admin.db.insert(settingsAudit).values({ scope: "secret", key, oldValue: null, newValue, changedBy: admin.adminId, changedByEmail: await auditEmail(admin) });
}

const failure = (error: unknown, fallback: string) => ({ error: error instanceof Error ? error.message : fallback });

/** 登録済みシークレットの名前一覧（値は Cloudflare からも取得できない） */
export async function listSecrets(cfg: CloudflareApiConfig | null): Promise<{ success: true; secrets: SecretEntry[] } | { error: string }> {
  if (!cfg) return { error: CLOUDFLARE_NOT_CONFIGURED };
  try {
    const secrets = await listWorkerSecrets(cfg);
    return { success: true, secrets: secrets.map((s) => ({ name: s.name, editable: !PROTECTED_SECRETS.has(s.name) })) };
  } catch (error) {
    console.error("Failed to list worker secrets:", error);
    return failure(error, "Failed to list secrets");
  }
}

export async function setSecret(admin: AdminContext, cfg: CloudflareApiConfig | null, name: string, value: string): Promise<Done> {
  if (!SECRET_NAME_PATTERN.test(name)) return { error: "INVALID_SECRET_NAME" };
  if (PROTECTED_SECRETS.has(name)) return { error: "SECRET_PROTECTED" };
  if (!value) return { error: "EMPTY_SECRET_VALUE" };
  if (!cfg) return { error: CLOUDFLARE_NOT_CONFIGURED };

  try {
    await putWorkerSecret(cfg, name, value);
  } catch (error) {
    console.error("Failed to set worker secret:", error);
    return failure(error, "Failed to set secret");
  }
  await auditSecret(admin, name, null);
  return { success: true };
}

export async function removeSecret(admin: AdminContext, cfg: CloudflareApiConfig | null, name: string): Promise<Done> {
  if (PROTECTED_SECRETS.has(name)) return { error: "SECRET_PROTECTED" };
  if (!cfg) return { error: CLOUDFLARE_NOT_CONFIGURED };

  try {
    await deleteWorkerSecret(cfg, name);
  } catch (error) {
    console.error("Failed to delete worker secret:", error);
    return failure(error, "Failed to delete secret");
  }
  await auditSecret(admin, name, "(deleted)");
  return { success: true };
}

/**
 * 【一時的】値を失った Web Push の鍵を回収するためだけの機能。
 * Cloudflare のシークレットは API からも読めないが、実行中の Worker は env から参照できる。
 * AUTH_SECRET は対象に含めない。漏れると全員になりすませる Cookie を作れてしまうため。
 * 回収し終えたら SECRET_REVEAL_ENABLED を false のままにする。
 */
export const SECRET_REVEAL_ENABLED = false;
const REVEALABLE = new Set(["VAPID_PRIVATE_KEY", "VAPID_SUBJECT"]);

export async function revealSecret(admin: AdminContext, env: Record<string, unknown>, name: string): Promise<{ success: true; value: string } | { error: string }> {
  if (!SECRET_REVEAL_ENABLED) return { error: "SECRET_REVEAL_DISABLED" };
  if (!REVEALABLE.has(name)) return { error: "SECRET_NOT_REVEALABLE" };

  const value = env[name];
  if (typeof value !== "string" || !value) return { error: "SECRET_NOT_FOUND" };

  // 見せたこと自体を残す。キーの接頭辞で「設定」ではなく「表示」だと区別する
  await auditSecret(admin, `reveal:${name}`, null);
  return { success: true, value };
}
