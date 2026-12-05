import { getAdminDb } from "@/lib/auth-helpers";
import { fetchAuditPage, type AuditKind } from "@modparks/core/admin/content";

/**
 * 監査ログの初期表示用（サーバーコンポーネントから呼ぶ）。
 * ページ送りはブラウザから lib/http/adminContentApi.ts を使う。
 */
const page = async <K extends AuditKind>(kind: K, limit: number, offset: number) => {
  const { db, userId } = await getAdminDb();
  return fetchAuditPage({ db, adminId: userId }, kind, limit, offset);
};

export const getSettingsAudits = (limit = 50, offset = 0) => page("settings", limit, offset);

export const getBackupAudits = (limit = 50, offset = 0) => page("backup", limit, offset);

export const getDdosAudits = (limit = 50, offset = 0) => page("ddos", limit, offset);
