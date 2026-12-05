import { runAutoBackup, type BackupContext } from "../backup/export";
import { generateSnapshot, type SnapshotContext } from "../snapshot/generate";
import { describeError } from "../errors/describe";

/**
 * 日次のバックアップと静的スナップショットの生成。
 *
 * スナップショットはバックアップと同じデータ源なので後段に置き、Cron の枠を増やさない。
 * バックアップの方が重要なので、スナップショットの失敗はバックアップの結果に伝播させない。
 */
export async function runDailyBackup(backup: BackupContext, snapshot: Omit<SnapshotContext, "db">) {
  const result = await runAutoBackup(backup);

  try {
    return { ...result, snapshot: { ok: true, detail: await generateSnapshot({ db: backup.db, ...snapshot }) } };
  } catch (error) {
    console.error("[CRON] Snapshot generation failed:", describeError(error));
    return { ...result, snapshot: { ok: false } };
  }
}
