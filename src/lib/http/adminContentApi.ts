import type * as content from "@modparks/core/admin/content";
import type { ChreeIdResyncResult, ChreeIdRunResult } from "@modparks/core/chreeid/bulkMigration";
import { getAppJson } from "@/lib/http/appApi";
import { sendAdminAction } from "@/lib/http/adminApi";

/**
 * 管理画面のコンテンツ削除・OAuth クライアント・監査ログ・ChreeID 一括発行のブラウザ側。
 * 以前の Server Action と同じ名前・引数・戻り値。
 */
type Success = { success: boolean };
const id = (value: string) => encodeURIComponent(value);

export const adminDeleteProject = (projectId: string) => sendAdminAction<Success>(`/api/app/admin/projects/${id(projectId)}`, "DELETE");

export const adminDeleteIdea = (ideaId: string) => sendAdminAction<Success>(`/api/app/admin/ideas/${id(ideaId)}`, "DELETE");

/** Server Action の頃は失敗を例外にせず { success: false, error } で返していたため、その形に戻す */
async function toggleClient(clientId: string, field: "trusted" | "disabled", value: boolean): Promise<{ success: boolean; error?: string }> {
  try {
    return await sendAdminAction<Success>(`/api/app/admin/oauth-clients/${id(clientId)}/${field}`, "PATCH", { value });
  } catch (e) {
    return { success: false, error: (e as Error).message };
  }
}

export const toggleOAuthClientTrusted = (clientId: string, isTrusted: boolean) => toggleClient(clientId, "trusted", isTrusted);

export const toggleOAuthClientDisabled = (clientId: string, isDisabled: boolean) => toggleClient(clientId, "disabled", isDisabled);

type AuditLog<K extends content.AuditKind> = (typeof content.AUDIT_TABLES)[K]["$inferSelect"];
const auditPage = <K extends content.AuditKind>(kind: K, limit: number, offset: number) =>
  getAppJson<content.AuditPage<AuditLog<K>>>(`/api/app/admin/audits/${kind}?limit=${limit}&offset=${offset}`);

export const getSettingsAudits = (limit = 50, offset = 0) => auditPage("settings", limit, offset);

export const getBackupAudits = (limit = 50, offset = 0) => auditPage("backup", limit, offset);

export const getDdosAudits = (limit = 50, offset = 0) => auditPage("ddos", limit, offset);

type ChreeIdResult<T> = { success: true; result: T } | { success: false; error: "NOT_CONFIGURED" };

export const runChreeIdMigrationAction = () => sendAdminAction<ChreeIdResult<ChreeIdRunResult>>("/api/app/admin/chreeid/migrate", "POST");

export const resyncChreeIdAction = (offset: number) => sendAdminAction<ChreeIdResult<ChreeIdResyncResult>>("/api/app/admin/chreeid/resync", "POST", { offset });
