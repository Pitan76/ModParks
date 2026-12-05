import * as schema from "../db/schema";
import type { Database } from "../db/client";

export type AuditAction =
  | "create"
  | "auto_create"
  | "restore"
  | "merge"
  | "delete"
  | "snapshot"
  | "drive_upload";

export type AuditEntry = {
  action: AuditAction;
  status: "success" | "failure";
  backupKey?: string;
  snapshotKey?: string;
  detail?: Record<string, unknown>;
  performedBy?: string;
  performedByEmail?: string;
};

/**
 * バックアップ操作を監査ログに記録します。
 *
 * 記録の失敗でバックアップ本体を失敗扱いにしないため、ここで畳みます。
 */
export const writeAuditLog = async (db: Database, entry: AuditEntry) => {
  try {
    await db.insert(schema.backupAudit).values({
      action: entry.action,
      status: entry.status,
      backupKey: entry.backupKey ?? null,
      snapshotKey: entry.snapshotKey ?? null,
      detail: entry.detail ?? null,
      performedBy: entry.performedBy ?? null,
      performedByEmail: entry.performedByEmail ?? null,
    });
  } catch (e) {
    console.error("[backup] Failed to write audit log:", e);
  }
};
