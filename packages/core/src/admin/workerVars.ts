import { settingsAudit } from "@modparks/core/db/schema";
import type { AdminContext } from "@modparks/core/admin/context";
import { type GithubRepoConfig, PROTECTED_VARS, createVarsPullRequest, fetchWranglerToml, parseVars } from "@modparks/core/admin/githubConfigRepo";
import { auditEmail } from "@modparks/core/admin/workerSecrets";

/**
 * 管理画面の Worker vars。[vars] はデプロイのたびに wrangler.toml で上書きされるため、
 * 変更は GitHub 上の wrangler.toml を書き換える Pull Request として提案する。戻り値は移設前の Server Action と同じ。
 */
export type WorkerVar = { key: string; value: string; editable: boolean };

const NOT_CONFIGURED = "GITHUB_CONFIG_REPO / GITHUB_CONFIG_TOKEN is not configured";
const failure = (error: unknown, fallback: string) => ({ error: error instanceof Error ? error.message : fallback });

export async function listWorkerVars(cfg: GithubRepoConfig | null): Promise<{ success: true; vars: WorkerVar[] } | { error: string }> {
  if (!cfg) return { error: NOT_CONFIGURED };
  try {
    const { content } = await fetchWranglerToml(cfg);
    const vars = Object.entries(parseVars(content)).map(([key, value]) => ({ key, value, editable: !PROTECTED_VARS.has(key) }));
    return { success: true, vars };
  } catch (error) {
    console.error("Failed to read worker vars:", error);
    return failure(error, "Failed to read worker vars");
  }
}

/** 入力の検査。問題があれば応答、無ければ null */
function rejectChanges(changes: Record<string, string>): { error: string } | null {
  const protectedKeys = Object.keys(changes).filter((k) => PROTECTED_VARS.has(k));
  if (protectedKeys.length > 0) return { error: `These vars cannot be edited from the admin UI: ${protectedKeys.join(", ")}` };
  if (Object.keys(changes).length === 0) return { error: "No changes provided" };
  return null;
}

async function openPullRequest(admin: AdminContext, cfg: GithubRepoConfig, changes: Record<string, string>) {
  const current = parseVars((await fetchWranglerToml(cfg)).content);
  // 実際に値が変わるものだけを対象にする
  const effective = Object.fromEntries(Object.entries(changes).filter(([k, v]) => current[k] !== v));
  if (Object.keys(effective).length === 0) return { error: "No changes provided" };

  const email = await auditEmail(admin);
  const prUrl = await createVarsPullRequest(cfg, effective, email ?? admin.adminId);
  await admin.db.insert(settingsAudit).values(Object.entries(effective).map(([key, value]) => ({
    scope: "vars" as const, key, oldValue: current[key] ?? null, newValue: value, prUrl, changedBy: admin.adminId, changedByEmail: email,
  })));
  return { success: true as const, prUrl };
}

export async function proposeWorkerVarsChange(admin: AdminContext, cfg: GithubRepoConfig | null, changes: Record<string, string>): Promise<{ success: true; prUrl: string } | { error: string }> {
  if (!cfg) return { error: NOT_CONFIGURED };
  const rejected = rejectChanges(changes);
  if (rejected) return rejected;

  try {
    return await openPullRequest(admin, cfg, changes);
  } catch (error) {
    console.error("Failed to propose worker vars change:", error);
    return failure(error, "Failed to create pull request");
  }
}
