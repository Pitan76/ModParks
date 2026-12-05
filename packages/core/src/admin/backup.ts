import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { users } from "@modparks/core/db/schema";
import { dumpToR2, type BackupContext } from "@modparks/core/backup/export";
import { writeAuditLog } from "@modparks/core/backup/audit";
import { getDriveConfig, uploadBackupToDrive } from "@modparks/core/backup/googleDrive";
import { isEncryptionConfigured } from "@modparks/core/backup/crypto";

/**
 * 管理画面のバックアップ操作（作成・一覧・削除・Drive 送信・退避）。戻り値は移設前の Server Action と同じ。
 * 復元とマージは admin/restore.ts。呼び出し側で管理者であることを確かめてから呼ぶ。
 */
export type BackupAdmin = { ctx: BackupContext; adminId: string };

export type ActionError = { success: false; error: string; message: string };

/** 画面は error の既知の値で文言を出し分け、それ以外は message をそのまま見せる */
export const toActionError = (e: unknown): ActionError => {
  const message = e instanceof Error ? e.message : String(e);
  const known = ["TWO_FACTOR_REQUIRED", "INVALID_CODE", "Forbidden", "Unauthorized"];
  return { success: false, error: known.includes(message) ? message : "ERROR", message };
};

/** 監査ログに残す操作者情報 */
export async function getActor(db: Database, userId: string) {
  const user = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).get();
  return { performedBy: userId, performedByEmail: user?.email ?? undefined };
}

/** backup/ と snapshot/ 以外のキーは受けない。R2 の他の利用者のファイルを触らせないため */
export const isBackupKey = (key: string) => key.startsWith("backup/") || key.startsWith("snapshot/");

/** 認可をしないので、必ず管理者の確認を済ませた処理からだけ呼ぶこと */
export async function loadBackupFromR2(bucket: R2Bucket, key: string) {
  if (!isBackupKey(key)) throw new Error("Invalid backup key");
  const obj = await bucket.get(key);
  if (!obj) throw new Error("Backup file not found in R2");
  return JSON.parse(await obj.text());
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function createBackup({ ctx, adminId }: BackupAdmin) {
  const actor = await getActor(ctx.db, adminId);
  try {
    const { key, drive } = await dumpToR2(ctx, "backup");
    await writeAuditLog(ctx.db, { action: "create", status: "success", backupKey: key, detail: { drive }, ...actor });
    return { success: true, key, driveError: drive?.error };
  } catch (e: unknown) {
    // 失敗も監査ログに残してから伝える
    await writeAuditLog(ctx.db, { action: "create", status: "failure", detail: { error: errorText(e) }, ...actor });
    throw e;
  }
}

export async function sendBackupToDrive({ ctx, adminId }: BackupAdmin, key: string): Promise<{ success: true; fileId: string; webViewLink?: string } | ActionError> {
  const actor = await getActor(ctx.db, adminId);
  const fileName = key.split("/").pop() ?? key;
  try {
    const payload = await loadBackupFromR2(ctx.bucket, key);
    const config = getDriveConfig(ctx.drive);
    if (!config) throw new Error("Google Drive backup is not configured");
    const uploaded = await uploadBackupToDrive(config, fileName, JSON.stringify(payload));
    await writeAuditLog(ctx.db, { action: "drive_upload", status: "success", backupKey: key, detail: { fileId: uploaded.id, fileName, parents: uploaded.parents }, ...actor });
    return { success: true, fileId: uploaded.id, webViewLink: uploaded.webViewLink };
  } catch (e: unknown) {
    // Drive は外部 I/O。失敗を記録し、画面には文言として返す
    await writeAuditLog(ctx.db, { action: "drive_upload", status: "failure", backupKey: key, detail: { error: errorText(e) }, ...actor });
    return toActionError(e);
  }
}

export async function deleteBackup({ ctx, adminId }: BackupAdmin, key: string) {
  if (!isBackupKey(key)) throw new Error("Invalid backup key");
  await ctx.bucket.delete(key);
  await writeAuditLog(ctx.db, { action: "delete", status: "success", backupKey: key, ...(await getActor(ctx.db, adminId)) });
  return { success: true };
}

/** 復元直前の状態を snapshot/ に退避し、そのキーとダウンロード URL を返す */
export async function createPreRestoreSnapshot({ ctx, adminId }: BackupAdmin) {
  const { key } = await dumpToR2(ctx, "snapshot");
  await writeAuditLog(ctx.db, { action: "snapshot", status: "success", snapshotKey: key, ...(await getActor(ctx.db, adminId)) });
  return { success: true, key, downloadUrl: `/api/app/admin/backups/download?key=${encodeURIComponent(key)}` };
}

export async function listBackups(bucket: R2Bucket) {
  const list = await bucket.list({ prefix: "backup/" });
  const backups = list.objects.map((obj) => ({ key: obj.key, size: obj.size, uploadedAt: obj.uploaded.toISOString() }));
  return backups.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
}

/** バックアップ関連の外部設定（暗号鍵・Google Drive）が揃っているか */
export function backupConfigStatus(ctx: BackupContext) {
  return { configured: isEncryptionConfigured(ctx.encryptionKey), driveConfigured: getDriveConfig(ctx.drive) !== null };
}
