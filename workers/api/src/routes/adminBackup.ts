import type { Context, Hono } from "hono";
import type { BackupContext } from "@modparks/core/backup/export";
import type { AdminContext } from "@modparks/core/admin/context";
import * as backup from "@modparks/core/admin/backup";
import * as restore from "@modparks/core/admin/restore";
import { requireTotp } from "@modparks/core/admin/reauth";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody, requireAdmin } from "../adminRoute";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * 管理画面のバックアップ（/api/app/admin/backups/*）。以前は Server Action（lib/actions/adminBackup.ts・
 * adminBackupQuery.ts）と Next のルート（/api/admin/backup/*）だった。
 * 暗号鍵は日次バックアップの Cron のためにこの Worker へ既に置いてあるので、同じものを使う。
 */
const BASE = "/api/app/admin/backups";

const backupContext = (c: Ctx, admin: AdminContext): BackupContext => ({
  db: admin.db, kv: c.env.SETTINGS_KV, bucket: c.env.modparks_storage, encryptionKey: c.env.BACKUP_ENCRYPTION_KEY, drive: c.env,
});
const backupAdmin = (c: Ctx, admin: AdminContext): backup.BackupAdmin => ({ ctx: backupContext(c, admin), adminId: admin.adminId });

const text = (value: unknown) => (typeof value === "string" ? value : "");
const optional = (value: unknown) => (typeof value === "string" && value ? value : undefined);

/** 上書き系は TOTP で確かめ直す。失敗は画面が分岐できる形（ActionError）で返す */
async function withTotp<T>(c: Ctx, admin: AdminContext, totpToken: unknown, run: () => Promise<T>) {
  try {
    await requireTotp(admin.db, c.env.AUTH, admin.adminId, text(totpToken));
  } catch (e) {
    return backup.toActionError(e);
  }
  return run();
}

const postRestore = adminRoute(async (c, admin) => {
  const b = await readBody(c);
  const ba = backupAdmin(c, admin);
  const options = b.options as restore.RestoreOptions | undefined;
  return withTotp(c, admin, b.totpToken, () => typeof b.json === "string"
    ? restore.restoreBackupFromJson(ba, b.json, optional(b.snapshotKey), options)
    : restore.restoreBackup(ba, text(b.key), optional(b.snapshotKey), options));
});

const postMerge = adminRoute(async (c, admin) => {
  const b = await readBody(c);
  return withTotp(c, admin, b.totpToken, () => restore.applyMerge(backupAdmin(c, admin), text(b.key), optional(b.snapshotKey)));
});

/** 管理者の手元へ JSON のまま落とす。snapshot/ は復元直前の切り戻し用で、これも落とせるようにする */
async function getDownload(c: Ctx) {
  const admin = await requireAdmin(c);
  if (admin instanceof Response) return admin;
  const key = c.req.query("key") ?? "";
  if (!backup.isBackupKey(key)) return c.json({ error: "Invalid key" }, 400);

  const obj = await c.env.modparks_storage.get(key);
  if (!obj) return c.json({ error: "Backup file not found" }, 404);
  const filename = key.split("/").pop() || "backup.json";
  return new Response(obj.body, { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" } });
}

export function registerAdminBackupApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.get(BASE, adminRoute((c) => backup.listBackups(c.env.modparks_storage)));
  app.post(BASE, adminRoute((c, admin) => backup.createBackup(backupAdmin(c, admin))));
  app.get(`${BASE}/status`, adminRoute(async (c, admin) => backup.backupConfigStatus(backupContext(c, admin))));
  app.get(`${BASE}/download`, getDownload);
  app.post(`${BASE}/drive`, adminRoute(async (c, admin) => backup.sendBackupToDrive(backupAdmin(c, admin), text((await readBody(c)).key))));
  app.post(`${BASE}/delete`, adminRoute(async (c, admin) => backup.deleteBackup(backupAdmin(c, admin), text((await readBody(c)).key))));
  app.post(`${BASE}/snapshot`, adminRoute((c, admin) => backup.createPreRestoreSnapshot(backupAdmin(c, admin))));
  app.post(`${BASE}/restore`, postRestore);
  app.post(`${BASE}/merge-plan`, adminRoute(async (c, admin) => restore.planMergeFromBackup(backupAdmin(c, admin), text((await readBody(c)).key))));
  app.post(`${BASE}/merge`, postMerge);

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["", "/status", "/download", "/drive", "/delete", "/snapshot", "/restore", "/merge-plan", "/merge"]) app.all(`${BASE}${path}`, methodNotAllowed);
}
