/**
 * 削除の墓標 (tombstone) 記録。
 *
 * マージ復元で「バックアップ後に削除された行」が復活するのを防ぐための記録です。
 * 削除処理の直後にこれを呼び、どの行が消されたかを残します。
 *
 * 行そのものは物理削除のままなので、通常の読み取りクエリには一切影響しません。
 */
import { deletedRecords } from "@modparks/core/db/schema";
import { TABLE_PRIMARY_KEYS } from "@modparks/core/backup/schemaConfig";
import type { Database } from "@modparks/core/db/client";
import type { BackupRow } from "@modparks/core/backup/rowTypes";
import { chunkRows } from "@modparks/core/db/chunkRows";

/**
 * 墓標を意図的に記録していない削除箇所。
 * 新しい削除処理を書くときは、ここに当てはまらない限り recordDeletion を呼ぶこと。
 *
 * - verificationToken / password_reset_tokens ... mergePolicy が "skip"。
 *   使い捨ての揮発トークンで、マージ対象外なので墓標を持つ意味がない。
 * - rate_limits / session ......................... 同上（"skip"）。
 * - account ....................................... mergePolicy が "manual"。
 *   自動マージされず管理者が個別に承認するため、墓標による自動抑制を使わない。
 */

/**
 * 複合主キーを墓標用の単一文字列に変換します。
 * 列の順序で意味が変わるため、順序は TABLE_PRIMARY_KEYS の定義に必ず合わせてください。
 * 呼び出し側で順序を意識せずに済む recordKeyFromRow の利用を推奨します。
 */
export function buildRecordKey(...parts: (string | number)[]): string {
  return parts.map(String).join(":");
}

/**
 * 行オブジェクトから、そのテーブルの主キー定義に従って墓標キーを生成します。
 * 列順は TABLE_PRIMARY_KEYS が単一の情報源なので、墓標側とマージ側で必ず一致します。
 */
export function recordKeyFromRow(tableName: string, row: BackupRow): string {
  const pkColumns = TABLE_PRIMARY_KEYS[tableName];
  if (!pkColumns) {
    throw new Error(`No primary key definition for table: ${tableName}`);
  }
  return buildRecordKey(...pkColumns.map((col) => row[col] as string | number));
}

/**
 * 削除された行を墓標として記録します。
 *
 * 記録の失敗が削除処理そのものを巻き添えにしないよう、エラーは握り潰します。
 * 墓標が欠けた場合の影響はマージ時にその行が復活しうることに留まり、
 * 削除操作自体を失敗させるより軽微だからです。
 */
export async function recordDeletion(
  db: Database,
  tableName: string,
  recordKeys: string | string[]
) {
  const keys = Array.isArray(recordKeys) ? recordKeys : [recordKeys];
  if (keys.length === 0) return;

  try {
    // 1 行 3 列。削除対象がまとまって来ると D1 のパラメータ上限を超えるため分割する
    for (const chunk of chunkRows(keys, 3)) {
      await db
        .insert(deletedRecords)
        .values(chunk.map((recordKey) => ({ tableName, recordKey, deletedAt: new Date() })))
        // 同じ行が再作成されてまた削除された場合に備え、重複はスキップせず日時を更新する
        .onConflictDoUpdate({
          target: [deletedRecords.tableName, deletedRecords.recordKey],
          set: { deletedAt: new Date() },
        });
    }
  } catch (e) {
    console.error(`[tombstone] Failed to record deletion for ${tableName}:`, e);
  }
}

/**
 * 指定テーブルについて、墓標に載っている主キーの集合を返します。
 * マージ時に「復活させてはいけない行」を判定するために使います。
 */
export async function getTombstonedKeys(db: Database, tableName: string): Promise<Set<string>> {
  const { eq } = await import("drizzle-orm");

  const rows = await db
    .select({ recordKey: deletedRecords.recordKey })
    .from(deletedRecords)
    .where(eq(deletedRecords.tableName, tableName))
    .all();

  return new Set(rows.map((r: { recordKey: string }) => r.recordKey));
}
