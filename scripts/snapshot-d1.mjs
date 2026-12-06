/**
 * 静的書き出しのビルド（next build）が読む、本番 D1 の写しを作る（src/lib/db-build.ts が読む）。
 * ページごとに remote で問い合わせるより速く、全ページが同じ時点のデータになる。
 *
 * `wrangler d1 export` は書き出しの間 D1 が問い合わせに応じなくなるため使わない。
 * 通常の SELECT（`wrangler d1 execute --remote`）で表ごとに読み、手元の SQLite に入れる。
 *
 * 写すのは公開ページの描画に使う表だけ。セッション・トークン・OAuth・監査ログなどの表は写さない。
 * 機微な列（メールアドレス・パスワードのハッシュ・API キーなど）は SELECT の時点で NULL にし、
 * 公開ページに出ない下書き・非公開の投稿は SELECT で除く。どちらも D1 の外へ出さないため。
 * 実行には D1 を読める認証が要る（手元は wrangler login、CI は CLOUDFLARE_API_TOKEN）。
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DATABASE_NAME = "modparks-db";

/** npx やシェルを通すと、Windows で SQL の空白が引数の区切りになるため、wrangler の本体を node で直接起動する */
const WRANGLER = path.join(process.cwd(), "node_modules", "wrangler", "bin", "wrangler.js");

const TABLES = [
  "users", "user_profiles", "user_settings", "user_follows", "profile_pins",
  "posts", "projects", "ideas", "post_translations", "comments", "favorites",
  "versions", "version_loaders", "version_mc_versions", "version_ideas", "version_download_daily",
  "project_media", "project_tags", "project_categories", "project_dependencies", "project_members",
  "project_hidden_recipes", "project_recipe_names", "idea_tags", "categories", "tags", "platforms",
  "collections", "collection_items", "collection_follows", "scan_appeals",
];

/** 読み出さずに NULL にする列。公開ページの描画には使わない */
const NULLED_COLUMNS = {
  users: ["email", "emailVerified", "password_hash", "github_id", "two_factor_secret"],
  user_settings: [
    "modrinth_api_key", "curseforge_api_key", "curseforge_author_token", "curseforge_verify_code",
    "curseforge_upload_api_token", "discord_webhook_url", "notification_prefs",
  ],
  projects: ["discord_webhook_url"],
};

/** 読み出す行の条件。公開ページに出ないものは D1 の外へ出さない */
const ROW_FILTERS = {
  posts: "visibility IN ('public', 'unlisted')",
};

/** 1 回の問い合わせで読む行数。応答が大きくなりすぎないようにする */
const PAGE_SIZE = 2000;

const outDir = path.join(process.cwd(), ".build");
const sqlitePath = path.join(outDir, "d1.sqlite");

/**
 * 外部（D1）との境界。失敗したら wrangler の JSON から理由だけを取り出して投げ直す
 * （execFileSync の既定のエラーでは、理由が長い出力の中に埋もれて CI のログで読みにくい）。
 * @returns {Record<string, unknown>[]}
 */
function query(sql) {
  try {
    const out = execFileSync(process.execPath, [WRANGLER, "d1", "execute", DATABASE_NAME, "--remote", "--json", "--command", sql], {
      encoding: "utf8",
      maxBuffer: 512 * 1024 * 1024,
      stdio: ["ignore", "pipe", "inherit"],
    });
    return JSON.parse(out)[0].results;
  } catch (error) {
    throw new Error(`D1 query failed: ${describeWranglerError(error)}
  SQL: ${sql.slice(0, 120)}`, { cause: error });
  }
}

function describeWranglerError(error) {
  const stdout = typeof error?.stdout === "string" ? error.stdout : "";
  if (!stdout.trim()) return String(error?.message ?? error);
  const { error: e } = JSON.parse(stdout);
  return [e?.text, ...(e?.notes ?? []).map((n) => n.text)].filter(Boolean).join(" / ");
}

const quote = (name) => `"${name.replaceAll('"', '""')}"`;
const sqlString = (value) => `'${value.replaceAll("'", "''")}'`;

/** 表と索引の定義。写しを本番と同じ形で作るため */
function readSchema() {
  const names = TABLES.map(sqlString).join(", ");
  return query(`SELECT type, sql FROM sqlite_master WHERE type IN ('table', 'index') AND tbl_name IN (${names}) AND sql IS NOT NULL ORDER BY type DESC`);
}

/** 機微な列を NULL に置き換えた SELECT の列の並び */
function selectList(table) {
  const nulled = new Set(NULLED_COLUMNS[table] ?? []);
  const columns = query(`SELECT name FROM pragma_table_info(${sqlString(table)})`).map((c) => String(c.name));
  for (const name of nulled) if (!columns.includes(name)) throw new Error(`Unknown column to null: ${table}.${name}`);
  return { columns, list: columns.map((c) => (nulled.has(c) ? `NULL AS ${quote(c)}` : quote(c))).join(", ") };
}

function copyTable(db, table) {
  const { columns, list } = selectList(table);
  const where = ROW_FILTERS[table] ? ` WHERE ${ROW_FILTERS[table]}` : "";
  const insert = db.prepare(`INSERT INTO ${quote(table)} (${columns.map(quote).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`);
  let total = 0;
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const rows = query(`SELECT ${list} FROM ${quote(table)}${where} ORDER BY rowid LIMIT ${PAGE_SIZE} OFFSET ${offset}`);
    for (const row of rows) insert.run(...columns.map((c) => row[c] ?? null));
    total += rows.length;
    if (rows.length < PAGE_SIZE) return total;
  }
}

mkdirSync(outDir, { recursive: true });
rmSync(sqlitePath, { force: true });

const db = new DatabaseSync(sqlitePath);
try {
  // 表を順に写すので、参照先より先に参照元の行が入ることがある。外部キーの確認を外す
  db.exec("PRAGMA foreign_keys = OFF");
  for (const { sql } of readSchema()) db.exec(String(sql));
  db.exec("BEGIN");
  for (const table of TABLES) console.log(`[snapshot-d1] ${table}: ${copyTable(db, table)} rows`);
  db.exec("COMMIT");
  db.exec("VACUUM");
} finally {
  db.close();
}
console.log(`[snapshot-d1] ${sqlitePath}`);
