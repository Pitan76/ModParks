import type { BatchItem } from "drizzle-orm/batch";

/**
 * バックアップで扱う 1 行。テーブルを横断して同じ処理を通すため列の型は持たない。
 * 値を読む側で型を確かめること。
 */
export type BackupRow = Record<string, unknown>;

/** テーブル名ごとの行の一覧 */
export type BackupTables = Record<string, BackupRow[]>;

/** D1 の batch に渡す文 */
export type BackupStatement = BatchItem<"sqlite">;

/** db.batch は空配列を受け付けないため、先頭要素を持つ型で渡す */
export type NonEmptyStatements = [BackupStatement, ...BackupStatement[]];
