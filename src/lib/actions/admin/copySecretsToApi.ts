"use server";

import { settingsAudit } from "@modparks/core/db/schema";
import { cloudflareApiConfigFrom } from "@modparks/core/admin/cloudflareSecrets";
import { copySecretsToApi as copy, type CopyOutcome } from "@modparks/core/admin/copySecrets";
import { getReauthenticatedAdminDb, getAuditEmail } from "@/lib/auth-helpers";

/**
 * 【移行用】メイン Worker のシークレットを modparks-api へ写す。
 * 値を持っているのは稼働中のメイン Worker だけなので、この操作だけは modparks-api へ移さずここで行う。
 * 移行が済んだら、このファイルと SecretCopyPanel を削除する。
 */
export async function copySecretsToApi(names: string[], totpToken: string): Promise<{ success: true; outcomes: CopyOutcome[] } | { error: string }> {
  let ctx;
  try {
    ctx = await getReauthenticatedAdminDb(totpToken);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unauthorized" };
  }

  const cfg = cloudflareApiConfigFrom(process.env);
  if (!cfg) return { error: "CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN / CLOUDFLARE_SCRIPT_NAME is not configured" };

  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const env = (await getCloudflareContext({ async: true })).env as unknown as Record<string, unknown>;
  const outcomes = await copy(cfg, env, names);

  const copied = outcomes.filter((o) => o.status === "copied");
  if (copied.length > 0) {
    const email = await getAuditEmail(ctx.db, ctx.userId);
    // 値は残さない。キーの接頭辞で「写した」操作だと区別する
    await ctx.db.insert(settingsAudit).values(copied.map((o) => ({
      scope: "secret" as const, key: `copy-to-api:${o.name}`, oldValue: null, newValue: null, changedBy: ctx.userId, changedByEmail: email,
    })));
  }
  return { success: true, outcomes };
}
