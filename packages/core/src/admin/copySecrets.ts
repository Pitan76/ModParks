import { type CloudflareApiConfig, putWorkerSecret } from "@modparks/core/admin/cloudflareSecrets";

/**
 * 【移行用】メイン Worker が持つシークレットを modparks-api へ写す。
 *
 * Cloudflare のシークレットは API からもダッシュボードからも読めず、手元に値が無いものは
 * 実行中のメイン Worker の env からしか取れない。値はメイン Worker から Cloudflare API へ直接渡し、
 * 画面にも監査ログにも出さない。移行が済んだら COPYABLE_TO_API を空にして使えなくする。
 *
 * AUTH_SECRET は含めない。modparks-api の稼働に元から必須で、すでに同じ値が入っているため。
 */
export const COPYABLE_TO_API = [
  "GOOGLE_DRIVE_FOLDER_ID",
  "GOOGLE_OAUTH_CLIENT_ID",
  "GOOGLE_OAUTH_CLIENT_SECRET",
  "GOOGLE_OAUTH_REFRESH_TOKEN",
  "GOOGLE_PRIVATE_KEY",
  "GOOGLE_SERVICE_ACCOUNT_EMAIL",
  "AUTH_GITHUB_ID",
  "AUTH_GITHUB_SECRET",
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "AUTH_RESEND_KEY",
  "OAUTH_ID_TOKEN_KEY",
  "RECIPE_CDN_SECRET",
  "BACKUP_ENCRYPTION_KEY",
  "GITHUB_CONFIG_TOKEN",
  "CLOUDFLARE_API_TOKEN",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "GITHUB_WEBHOOK_SECRET",
  "GITHUB_TOKEN",
  "GITHUB_APP_ID",
  "GITHUB_APP_PRIVATE_KEY",
] as const;

export const API_SCRIPT_NAME = "modparks-api";

/** copied: 写した / missing: メイン Worker に値が無い / failed: Cloudflare API が拒否した */
export type CopyOutcome = { name: string; status: "copied" | "missing" | "failed" };

export async function copySecretsToApi(cfg: CloudflareApiConfig, env: Record<string, unknown>, names: string[]): Promise<CopyOutcome[]> {
  const target: CloudflareApiConfig = { ...cfg, scriptName: API_SCRIPT_NAME };
  const allowed = names.filter((n): n is (typeof COPYABLE_TO_API)[number] => (COPYABLE_TO_API as readonly string[]).includes(n));

  const outcomes: CopyOutcome[] = [];
  for (const name of allowed) {
    const value = env[name];
    if (typeof value !== "string" || !value) {
      outcomes.push({ name, status: "missing" });
      continue;
    }
    outcomes.push({ name, status: await putOne(target, name, value) });
  }
  return outcomes;
}

async function putOne(cfg: CloudflareApiConfig, name: string, value: string): Promise<"copied" | "failed"> {
  try {
    await putWorkerSecret(cfg, name, value);
    return "copied";
  } catch (error) {
    // エラーには値を含めない（cloudflareSecrets.ts が message だけを取り出している）
    console.error(`Failed to copy secret ${name} to ${cfg.scriptName}:`, error);
    return "failed";
  }
}
