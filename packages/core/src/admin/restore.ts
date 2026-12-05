import { dumpToR2 } from "@modparks/core/backup/export";
import { writeAuditLog } from "@modparks/core/backup/audit";
import { importBackupData, loadBackupTables, type RestoreOptions } from "@modparks/core/backup/import";
import { applyMerge as runMerge, planMerge } from "@modparks/core/backup/merge";
import { getActor, loadBackupFromR2, toActionError, type BackupAdmin } from "@modparks/core/admin/backup";

/**
 * 管理画面の復元とマージ。戻り値は移設前の Server Action と同じ。
 * TOTP の再認証は呼び出し側で済ませる（admin/reauth.ts）。
 */
export type { RestoreOptions };

type Actor = Awaited<ReturnType<typeof getActor>>;

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** 指定が無ければ、上書きの直前に今の状態を退避しておく（切り戻し用） */
async function ensureSnapshot(admin: BackupAdmin, snapshotKey: string | undefined): Promise<string> {
  return snapshotKey ?? (await dumpToR2(admin.ctx, "snapshot")).key;
}

/** 検証済みのテーブルデータで DB を置換する */
async function performRestore(admin: BackupAdmin, payload: unknown, snapshotKey: string | undefined, actor: Actor, backupKey?: string, options?: RestoreOptions) {
  const { db, encryptionKey } = admin.ctx;
  const tables = await loadBackupTables(payload, encryptionKey);
  const effectiveSnapshotKey = await ensureSnapshot(admin, snapshotKey);
  const rowCounts = Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.length]));

  try {
    await importBackupData(db, tables, options);
  } catch (e: unknown) {
    // 失敗も監査ログに残してから伝える
    await writeAuditLog(db, { action: "restore", status: "failure", backupKey, snapshotKey: effectiveSnapshotKey, detail: { error: errorText(e) }, ...actor });
    throw e;
  }

  await writeAuditLog(db, { action: "restore", status: "success", backupKey, snapshotKey: effectiveSnapshotKey, detail: { rowCounts, mode: options?.mode ?? "all" }, ...actor });
  return { success: true, snapshotKey: effectiveSnapshotKey };
}

/** R2 上のバックアップから復元する。失敗は画面へ文言として返す */
export async function restoreBackup(admin: BackupAdmin, key: string, snapshotKey?: string, options?: RestoreOptions) {
  try {
    const actor = await getActor(admin.ctx.db, admin.adminId);
    return await performRestore(admin, await loadBackupFromR2(admin.ctx.bucket, key), snapshotKey, actor, key, options);
  } catch (e: unknown) {
    return toActionError(e);
  }
}

/** アップロードされた JSON から復元する */
export async function restoreBackupFromJson(admin: BackupAdmin, jsonStr: string, snapshotKey?: string, options?: RestoreOptions) {
  try {
    const actor = await getActor(admin.ctx.db, admin.adminId);
    return await performRestore(admin, JSON.parse(jsonStr), snapshotKey, actor, undefined, options);
  } catch (e: unknown) {
    return toActionError(e);
  }
}

export const planMergeFromBackup = async ({ ctx }: BackupAdmin, key: string) => planMerge(ctx.db, await loadBackupFromR2(ctx.bucket, key), ctx.encryptionKey);

export const planMergeFromJson = ({ ctx }: BackupAdmin, jsonStr: string) => planMerge(ctx.db, JSON.parse(jsonStr), ctx.encryptionKey);

/** マージを実行する。直前の状態は snapshot/ に退避する */
export async function applyMerge(admin: BackupAdmin, key: string, snapshotKey?: string) {
  const { db } = admin.ctx;
  let actor: Actor, payload: unknown, effectiveSnapshotKey: string;
  try {
    actor = await getActor(db, admin.adminId);
    payload = await loadBackupFromR2(admin.ctx.bucket, key);
    effectiveSnapshotKey = await ensureSnapshot(admin, snapshotKey);
  } catch (e: unknown) {
    return toActionError(e);
  }

  try {
    const plan = await runMerge(db, payload, admin.ctx.encryptionKey);
    await writeAuditLog(db, { action: "merge", status: "success", backupKey: key, snapshotKey: effectiveSnapshotKey, detail: { totals: plan.totals }, ...actor });
    return { success: true, plan, snapshotKey: effectiveSnapshotKey };
  } catch (e: unknown) {
    await writeAuditLog(db, { action: "merge", status: "failure", backupKey: key, snapshotKey: effectiveSnapshotKey, detail: { error: errorText(e) }, ...actor });
    return toActionError(e);
  }
}
