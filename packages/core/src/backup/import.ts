import { getTableColumns, eq } from "drizzle-orm";
import { SCHEMA_TABLES, TABLE_RESTORE_ORDER } from "@modparks/core/backup/schemaConfig";
import type { Database } from "@modparks/core/db/client";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { projects, versions } from "@modparks/core/db/schema";
import type { BackupRow, BackupTables, BackupStatement, NonEmptyStatements } from "@modparks/core/backup/rowTypes";
import { chunkObjectRows } from "@modparks/core/db/chunkRows";

export const SUPPORTED_BACKUP_VERSIONS = ["1.0"];

export type RestoreOptions = {
  mode?: "all" | "downloads_only" | "selected_tables";
  selectedTables?: string[];
};

/**
 * バックアップペイロードの形式を検証します。
 */
export const validateBackupPayload = (payload: unknown): Record<string, unknown> => {
  const p = payload as { version?: string; tables?: Record<string, unknown> } | null;

  if (!p || typeof p !== "object" || !p.tables) {
    throw new Error("Invalid backup file format");
  }
  if (!p.version || !SUPPORTED_BACKUP_VERSIONS.includes(p.version)) {
    throw new Error(
      `Unsupported backup version: ${p.version ?? "(none)"}. Supported: ${SUPPORTED_BACKUP_VERSIONS.join(", ")}`
    );
  }

  const unknownTables = Object.keys(p.tables).filter((t) => !SCHEMA_TABLES[t]);
  if (unknownTables.length > 0) {
    throw new Error("Backup contains tables unknown to the current schema: " + unknownTables.join(", "));
  }

  return p.tables;
};

/**
 * バックアップを検証し、暗号化されたテーブルを復号して使える形にします。
 * @param encryptionKey BACKUP_ENCRYPTION_KEY。取り出し元が実行環境ごとに違うため呼び出し側が渡す
 */
export const loadBackupTables = async (payload: unknown, encryptionKey: string | undefined): Promise<BackupTables> => {
  const rawTables = validateBackupPayload(payload);
  const { isEncryptedEnvelope, decryptJson } = await import("@modparks/core/backup/crypto");

  const tables: BackupTables = {};
  for (const [name, value] of Object.entries(rawTables)) {
    if (isEncryptedEnvelope(value)) {
      tables[name] = (await decryptJson(value, encryptionKey)) as BackupRow[];
    } else if (Array.isArray(value)) {
      tables[name] = value;
    } else {
      throw new Error(`Unexpected data shape for table: ${name}`);
    }
  }

  return tables;
};

/**
 * JSON から読み戻した行を、drizzle が受け付ける型に復元します。
 */
export const reviveRows = (tableObj: SQLiteTable, rows: BackupRow[]): BackupRow[] => {
  const columns = getTableColumns(tableObj);

  const timestampColumns = Object.entries(columns)
    .filter(([, col]) => col.constructor.name === "SQLiteTimestamp")
    .map(([name]) => name);

  if (timestampColumns.length === 0) return rows;

  return rows.map((row) => {
    const revived = { ...row };
    for (const name of timestampColumns) {
      const value = row[name];
      if (value !== null && value !== undefined && !(value instanceof Date)) {
        revived[name] = new Date(value as string | number);
      }
    }
    return revived;
  });
};

/**
 * 指定されたテーブルデータを用いてデータベースをリストアします。
 */
export const importBackupData = async (
  db: Database,
  tablesData: BackupTables,
  options?: RestoreOptions
) => {
  const mode = options?.mode ?? "all";
  const statements: BackupStatement[] = [];

  if (mode === "downloads_only") {
    // downloads_only: We only update download counts of projects and versions based on ID
    if (tablesData.projects && SCHEMA_TABLES.projects) {
      for (const row of tablesData.projects) {
        if (typeof row.id === "string") {
          statements.push(
            db.update(projects)
              .set({
                downloads: Number(row.downloads ?? 0),
                totalDownloads: Number(row.totalDownloads ?? 0),
              })
              .where(eq(projects.id, row.id))
          );
        }
      }
    }

    if (tablesData.versions && SCHEMA_TABLES.versions) {
      for (const row of tablesData.versions) {
        if (typeof row.id === "string") {
          statements.push(
            db.update(versions)
              .set({
                downloads: Number(row.downloads ?? 0),
              })
              .where(eq(versions.id, row.id))
          );
        }
      }
    }
  } else if (mode === "selected_tables") {
    // selected_tables: Delete and insert only for selected tables
    const selected = options?.selectedTables ?? [];

    for (const tableName of [...TABLE_RESTORE_ORDER].reverse()) {
      if (selected.includes(tableName)) {
        const tableObj = SCHEMA_TABLES[tableName];
        if (tableObj) statements.push(db.delete(tableObj));
      }
    }

    for (const tableName of TABLE_RESTORE_ORDER) {
      if (selected.includes(tableName)) {
        const tableObj = SCHEMA_TABLES[tableName];
        const rows = tablesData[tableName];
        if (tableObj && rows && rows.length > 0) {
          for (const chunk of chunkObjectRows(reviveRows(tableObj, rows))) {
            statements.push(db.insert(tableObj).values(chunk));
          }
        }
      }
    }
  } else {
    // mode === "all": Original full restore behavior
    for (const tableName of [...TABLE_RESTORE_ORDER].reverse()) {
      const tableObj = SCHEMA_TABLES[tableName];
      if (tableObj) statements.push(db.delete(tableObj));
    }

    for (const tableName of TABLE_RESTORE_ORDER) {
      const tableObj = SCHEMA_TABLES[tableName];
      const rows = tablesData[tableName];
      if (tableObj && rows && rows.length > 0) {
        for (const chunk of chunkObjectRows(reviveRows(tableObj, rows))) {
          statements.push(db.insert(tableObj).values(chunk));
        }
      }
    }
  }

  if (statements.length === 0) return;

  // Batch execute statements in chunks of 100 to avoid D1 request limitations
  const batchSize = 100;
  for (let i = 0; i < statements.length; i += batchSize) {
    const chunk = statements.slice(i, i + batchSize);
    await db.batch(chunk as NonEmptyStatements);
  }
};
