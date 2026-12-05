import * as schema from "@modparks/core/db/schema";
import type { Database } from "@/lib/db";
import type { BackupContext } from "@modparks/core/backup/export";
import type { DriveEnv } from "@modparks/core/backup/googleDrive";
import { getSettingsKV } from "@/lib/kv";
import { getR2Bucket } from "@/lib/r2";

export { SCHEMA_TABLES, TABLE_RESTORE_ORDER, TABLE_PRIMARY_KEYS } from "@modparks/core/backup/schemaConfig";
export { BACKUP_FORMAT_VERSION, dumpToR2, pruneOldBackups, runAutoBackup } from "@modparks/core/backup/export";
export { writeAuditLog, type AuditAction, type AuditEntry } from "@modparks/core/backup/audit";
export { SUPPORTED_BACKUP_VERSIONS, validateBackupPayload, loadBackupTables, reviveRows, importBackupData } from "./backupImport";
export type { RestoreOptions } from "./backupImport";

/**
 * 監査ログに残す操作者情報を取得します。
 */
export const getActor = async (db: Database, userId: string) => {
  try {
    const { eq } = await import("drizzle-orm");
    const user = await db
      .select({ email: schema.users.email })
      .from(schema.users)
      .where(eq(schema.users.id, userId))
      .get();
    return { performedBy: userId, performedByEmail: user?.email ?? undefined };
  } catch {
    return { performedBy: userId, performedByEmail: undefined };
  }
};

/**
 * Google Drive 連携の設定を process.env から取り出します。
 *
 * 秘密値は OpenNext が process.env へ写すため、Next 側はここから読みます。
 */
export const readDriveEnv = (): DriveEnv => ({
  GOOGLE_DRIVE_FOLDER_ID: process.env.GOOGLE_DRIVE_FOLDER_ID,
  GOOGLE_OAUTH_CLIENT_ID: process.env.GOOGLE_OAUTH_CLIENT_ID,
  GOOGLE_OAUTH_CLIENT_SECRET: process.env.GOOGLE_OAUTH_CLIENT_SECRET,
  GOOGLE_OAUTH_REFRESH_TOKEN: process.env.GOOGLE_OAUTH_REFRESH_TOKEN,
  GOOGLE_SERVICE_ACCOUNT_EMAIL: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
  GOOGLE_PRIVATE_KEY: process.env.GOOGLE_PRIVATE_KEY,
});

/**
 * バックアップ処理に渡す資源を Next 側の環境から組み立てます。

 */
export const getBackupContext = async (db: Database): Promise<BackupContext> => ({
  db,
  kv: await getSettingsKV(),
  bucket: await getR2Bucket(),
  encryptionKey: process.env.BACKUP_ENCRYPTION_KEY,
  drive: readDriveEnv(),
});
