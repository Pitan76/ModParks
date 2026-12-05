import { eq } from "drizzle-orm";
import { tags, platforms, settingsAudit, users } from "@modparks/core/db/schema";
import { recordDeletion } from "@modparks/core/backup/tombstone";
import { SETTINGS_KEY, appSettingsSchema, normalizeAppSettings, type AppSettings } from "@modparks/core/config/appSettings";
import { readAppSettings } from "@modparks/core/config/readSettings";
import { checkSenderDomain } from "@modparks/core/mail/resendApi";
import type { AdminContext } from "@modparks/core/admin/context";

/** 管理画面のタグ・プラットフォーム・アプリ設定。戻り値は移設前の Server Action と同じ */

export async function createTag({ db }: AdminContext, name: string, slug: string, description?: string) {
  await db.insert(tags).values({ name, slug, description });
  return { success: true };
}

export async function updateTag({ db }: AdminContext, id: string, name: string, slug: string, description?: string) {
  await db.update(tags).set({ name, slug, description }).where(eq(tags.id, id));
  return { success: true };
}

export async function deleteTag({ db }: AdminContext, id: string) {
  await db.delete(tags).where(eq(tags.id, id));
  await recordDeletion(db, "tags", id);
  return { success: true };
}

export async function createPlatform({ db }: AdminContext, name: string, slug: string, iconUrl?: string) {
  await db.insert(platforms).values({ name, slug, iconUrl });
  return { success: true };
}

export async function updatePlatform({ db }: AdminContext, id: string, name: string, slug: string, iconUrl?: string) {
  await db.update(platforms).set({ name, slug, iconUrl }).where(eq(platforms.id, id));
  return { success: true };
}

export async function deletePlatform({ db }: AdminContext, id: string) {
  await db.delete(platforms).where(eq(platforms.id, id));
  await recordDeletion(db, "platforms", id);
  return { success: true };
}

export type AppSettingsDeps = { kv: KVNamespace; resendKey: string | undefined };
type UpdateResult = { success: true; settings: AppSettings; warning?: string } | { error: string };

/**
 * 送信元アドレスを変えるときは、Resend で検証済みのドメインかを確認する。
 * 未検証のまま保存すると認証メールが一切送れなくなるため。Resend 側の障害では警告にとどめる。
 */
async function checkMailFrom(resendKey: string | undefined, address: string): Promise<{ error?: string; warning?: string }> {
  const check = await checkSenderDomain(resendKey, address);
  if (check.ok) return {};
  if (check.kind === "unverified") {
    const known = check.verified.length > 0 ? check.verified.join(", ") : "(none)";
    return { error: `Domain "${check.domain}" is not verified in Resend. Verified domains: ${known}` };
  }
  return { warning: `Could not verify the sender domain with Resend (${check.reason}). Please confirm that email delivery still works.` };
}

/** KV に全体を JSON で書き戻し、変更のあったキーだけを D1 の監査ログに残す */
export async function updateAppSettings({ db, adminId }: AdminContext, deps: AppSettingsDeps, input: Partial<AppSettings>): Promise<UpdateResult> {
  const current = await readAppSettings(deps.kv);
  const parsed = appSettingsSchema.safeParse(normalizeAppSettings({ ...current, ...input }));
  if (!parsed.success) return { error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ") };

  const next = parsed.data;
  if (next.apiDefaultLimit > next.apiMaxLimit) return { error: "apiDefaultLimit must be less than or equal to apiMaxLimit" };

  const changed = (Object.keys(next) as (keyof AppSettings)[]).filter((key) => next[key] !== current[key]);
  if (changed.length === 0) return { success: true, settings: next };

  const mail = changed.includes("mailFromAddress") ? await checkMailFrom(deps.resendKey, next.mailFromAddress) : {};
  if (mail.error) return { error: mail.error };

  await deps.kv.put(SETTINGS_KEY, JSON.stringify(next));

  const actor = await db.select({ email: users.email }).from(users).where(eq(users.id, adminId)).get();
  await db.insert(settingsAudit).values(changed.map((key) => ({
    scope: "app" as const,
    key,
    oldValue: JSON.stringify(current[key]),
    newValue: JSON.stringify(next[key]),
    changedBy: adminId,
    changedByEmail: actor?.email ?? undefined,
  })));

  return { success: true, settings: next, warning: mail.warning };
}
