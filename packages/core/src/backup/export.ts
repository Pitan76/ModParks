import { SCHEMA_TABLES } from "./schemaConfig";
import { SENSITIVE_TABLES, encryptJson } from "./crypto";
import { getDriveConfig, pruneDriveBackups, uploadBackupToDrive, type DriveEnv } from "./googleDrive";
import { writeAuditLog } from "./audit";
import { readAppSettings } from "../config/readSettings";
import { uploadToR2, deleteFromR2 } from "../r2";
import type { Database } from "../db/client";

export const BACKUP_FORMAT_VERSION = "1.0";

/** バックアップが使う資源一式。Next 側と modparks-api の双方が組み立てて渡す */
export type BackupContext = {
  db: Database;
  kv: KVNamespace;
  /** バックアップの保存先（modparks_storage） */
  bucket: R2Bucket;
  /** BACKUP_ENCRYPTION_KEY。認証情報を含むテーブルの暗号化に使う */
  encryptionKey: string | undefined;
  drive: DriveEnv;
};

export type DriveMirrorResult = {
  attempted: boolean;
  fileId?: string;
  webViewLink?: string;
  error?: string;
};

/**
 * バックアップを Google Drive にも退避します。
 *
 * R2 への保存は済んでいるため、ここの失敗は結果に記録するだけにします。
 */
const mirrorToDrive = async (ctx: BackupContext, key: string, jsonStr: string): Promise<DriveMirrorResult> => {
  const settings = await readAppSettings(ctx.kv);
  if (!settings.driveBackupEnabled) return { attempted: false };

  const config = getDriveConfig(ctx.drive);
  if (!config) {
    return {
      attempted: true,
      error: "Google Drive backup is enabled but GOOGLE_DRIVE_FOLDER_ID and its credentials are not all set",
    };
  }

  try {
    const uploaded = await uploadBackupToDrive(config, key.split("/").pop() ?? key, jsonStr);
    await pruneDriveBackups(config, settings.autoBackupKeepCount);

    return { attempted: true, fileId: uploaded.id, webViewLink: uploaded.webViewLink };
  } catch (e: unknown) {
    console.error("[backup] Google Drive mirror failed:", e);
    return { attempted: true, error: e instanceof Error ? e.message : String(e) };
  }
};

/**
 * 全テーブルのデータをダンプして R2 に保存し、そのキーを返します。
 */
export const dumpToR2 = async (ctx: BackupContext, prefix: "backup" | "snapshot") => {
  const tables: Record<string, unknown> = {};
  for (const [tableName, tableObj] of Object.entries(SCHEMA_TABLES)) {
    const data = await ctx.db.select().from(tableObj).all();
    tables[tableName] = SENSITIVE_TABLES.has(tableName) ? await encryptJson(data, ctx.encryptionKey) : data;
  }

  const payload = { version: BACKUP_FORMAT_VERSION, timestamp: Date.now(), tables };
  const jsonStr = JSON.stringify(payload);
  const key = `${prefix}/${prefix}_${payload.timestamp}.json`;

  await uploadToR2(ctx.bucket, key, jsonStr, "application/json");
  const drive = prefix === "backup" ? await mirrorToDrive(ctx, key, jsonStr) : undefined;

  return { key, drive };
};

/**
 * 世代数を保つため、backup/ 配下の古いものから削除します。
 */
export const pruneOldBackups = async (bucket: R2Bucket, keepCount: number): Promise<string[]> => {
  const list = await bucket.list({ prefix: "backup/" });
  const stale = [...list.objects]
    .sort((a, b) => b.uploaded.getTime() - a.uploaded.getTime())
    .slice(keepCount);

  for (const obj of stale) await deleteFromR2(bucket, obj.key);

  return stale.map((o) => o.key);
};

/**
 * cron から呼ばれる自動バックアップ。
 *
 * 失敗は監査ログに残してから呼び出し元へ伝える。
 */
export const runAutoBackup = async (ctx: BackupContext) => {
  const settings = await readAppSettings(ctx.kv);
  if (!settings.autoBackupEnabled) return { success: true, skipped: true, reason: "disabled" as const };

  try {
    const { key, drive } = await dumpToR2(ctx, "backup");
    const pruned = await pruneOldBackups(ctx.bucket, settings.autoBackupKeepCount);
    await writeAuditLog(ctx.db, { action: "auto_create", status: "success", backupKey: key, detail: { prunedKeys: pruned, drive } });

    return { success: true, skipped: false, key, pruned, drive };
  } catch (e: unknown) {
    await writeAuditLog(ctx.db, { action: "auto_create", status: "failure", detail: { error: e instanceof Error ? e.message : String(e) } });
    throw e;
  }
};
