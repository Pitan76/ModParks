import type * as backup from "@modparks/core/admin/backup";
import type * as restore from "@modparks/core/admin/restore";
import { getAppJson, sendAppAction, type LooseUnion } from "@/lib/http/appApi";

/**
 * 管理画面のバックアップのブラウザ側。以前の Server Action（lib/actions/adminBackup.ts・adminBackupQuery.ts）と
 * 同じ名前・引数・戻り値。
 */
type Result<F extends (...args: never[]) => unknown> = LooseUnion<Awaited<ReturnType<F>>>;
const BASE = "/api/app/admin/backups";

export const getBackups = () => getAppJson<Awaited<ReturnType<typeof backup.listBackups>>>(BASE);

export const createBackup = () => sendAppAction<Result<typeof backup.createBackup>>(BASE, "POST");

export const sendBackupToDrive = (key: string) => sendAppAction<Result<typeof backup.sendBackupToDrive>>(`${BASE}/drive`, "POST", { key });

export const deleteBackup = (key: string) => sendAppAction<Result<typeof backup.deleteBackup>>(`${BASE}/delete`, "POST", { key });

export const createPreRestoreSnapshot = () => sendAppAction<Result<typeof backup.createPreRestoreSnapshot>>(`${BASE}/snapshot`, "POST");

export const restoreBackup = (key: string, totpToken: string, snapshotKey?: string, options?: restore.RestoreOptions) =>
  sendAppAction<Result<typeof restore.restoreBackup>>(`${BASE}/restore`, "POST", { key, totpToken, snapshotKey, options });

export const restoreBackupFromJson = (json: string, totpToken: string, snapshotKey?: string, options?: restore.RestoreOptions) =>
  sendAppAction<Result<typeof restore.restoreBackupFromJson>>(`${BASE}/restore`, "POST", { json, totpToken, snapshotKey, options });

export const planMergeFromBackup = (key: string) => sendAppAction<Awaited<ReturnType<typeof restore.planMergeFromBackup>>>(`${BASE}/merge-plan`, "POST", { key });

export const applyMergeFromBackup = (key: string, totpToken: string, snapshotKey?: string) =>
  sendAppAction<Result<typeof restore.applyMerge>>(`${BASE}/merge`, "POST", { key, totpToken, snapshotKey });
