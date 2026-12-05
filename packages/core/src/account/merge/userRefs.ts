import { is } from "drizzle-orm";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import * as schema from "@modparks/core/db/schema";
import { users } from "@modparks/core/db/schema";

/**
 * users.id を参照する表の一覧を schema から導く。
 *
 * 付け替え対象を手書きの一覧にすると、表を追加したときに漏れ、統合される側の削除に伴う
 * cascade でその行が黙って消える。schema から導けば追加した表も自動で対象に入る。
 */

/** ユーザーを参照する表と、その表で付け替える列 */
export type UserRefTable = {
  table: string;
  columns: string[];
  /** 参照列が主キー・一意制約に含まれる。付け替え先に同じ行があると衝突するため UPDATE OR IGNORE にする */
  unique: boolean;
};

/**
 * 引き継がない表。ログイン状態や一時トークンで、統合後に残すと統合される側として振る舞えてしまう。
 * 行は users の削除に伴う cascade で消える。
 */
export const DROPPED_TABLES: ReadonlySet<string> = new Set([
  "session",
  "password_reset_tokens",
  "trusted_devices",
  "push_subscriptions",
  "oauth_auth_codes",
  "oauth_access_tokens",
  "oauth_refresh_tokens",
]);

const isSqliteTable = (value: unknown): value is SQLiteTable => is(value, SQLiteTable);

/** 主キー・一意制約・一意インデックスに含まれる列名 */
function uniqueColumnNames(config: ReturnType<typeof getTableConfig>): Set<string> {
  const names = new Set<string>();
  for (const col of config.columns) {
    if (col.primary || col.isUnique) names.add(col.name);
  }
  for (const pk of config.primaryKeys) pk.columns.forEach((c) => names.add(c.name));
  for (const uq of config.uniqueConstraints) uq.columns.forEach((c) => names.add(c.name));
  for (const idx of config.indexes) {
    if (!idx.config.unique) continue;
    for (const c of idx.config.columns) {
      if ("name" in c) names.add(c.name);
    }
  }
  return names;
}

function toUserRefTable(table: SQLiteTable): UserRefTable | null {
  const config = getTableConfig(table);
  const columns = config.foreignKeys
    .map((fk) => fk.reference())
    .filter((ref) => ref.foreignTable === users)
    .flatMap((ref) => ref.columns.map((c) => c.name));
  if (columns.length === 0) return null;

  const uniques = uniqueColumnNames(config);
  return { table: config.name, columns, unique: columns.some((c) => uniques.has(c)) };
}

let cached: UserRefTable[] | null = null;

/** users.id を参照する全表。統合の文を組むたびに schema を走査しないよう、初回の結果を使い回す */
export function listUserRefTables(): UserRefTable[] {
  if (cached) return cached;
  cached = (Object.values(schema) as unknown[])
    .filter(isSqliteTable)
    .map(toUserRefTable)
    .filter((t): t is UserRefTable => t !== null);
  return cached;
}

/** 付け替える表（引き継がない表を除く） */
export const listMovedTables = () => listUserRefTables().filter((t) => !DROPPED_TABLES.has(t.table));

/** 1ユーザー1行の表で、付け替えの前に値を補完する対象の列（null 可・一意でない・主キーでない） */
export function fillableColumns(table: SQLiteTable): string[] {
  const config = getTableConfig(table);
  const uniques = uniqueColumnNames(config);
  return config.columns
    .filter((c) => !c.notNull && !uniques.has(c.name))
    .map((c) => c.name);
}
