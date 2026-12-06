/**
 * 静的書き出しのビルド（next build）が読む、本番 D1 の写しを作る（src/lib/db-build.ts が読む）。
 * ページごとに remote で問い合わせるより速く、全ページが同じ時点のデータになる。
 *
 * 写すのは公開ページの描画に使う表だけ。セッション・トークン・OAuth・監査ログなどの表は写さない。
 * 写した表に残る機微な列（メールアドレス・パスワードのハッシュ・API キーなど）と、
 * 公開ページに出ない下書き・非公開の投稿は、読み込んだ直後に消す。
 * 実行には D1 を読める認証が要る（手元は wrangler login、CI は CLOUDFLARE_API_TOKEN）。
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DATABASE_NAME = "modparks-db";

const TABLES = [
  "users", "user_profiles", "user_settings", "user_follows", "profile_pins",
  "posts", "projects", "ideas", "post_translations", "comments", "favorites",
  "versions", "version_loaders", "version_mc_versions", "version_ideas", "version_download_daily",
  "project_media", "project_tags", "project_categories", "project_dependencies", "project_members",
  "project_hidden_recipes", "project_recipe_names", "idea_tags", "categories", "tags", "platforms",
  "collections", "collection_items", "collection_follows", "scan_appeals",
];

/** 読み込んだ直後に消す値。公開ページの描画には使わない */
const SCRUB = [
  `UPDATE users SET email = NULL, emailVerified = NULL, password_hash = NULL, github_id = NULL, two_factor_secret = NULL`,
  `UPDATE user_settings SET modrinth_api_key = NULL, curseforge_api_key = NULL, curseforge_author_token = NULL,
     curseforge_verify_code = NULL, curseforge_upload_api_token = NULL, discord_webhook_url = NULL, notification_prefs = NULL`,
  `UPDATE projects SET discord_webhook_url = NULL`,
  `DELETE FROM posts WHERE visibility NOT IN ('public', 'unlisted')`,
];

const outDir = path.join(process.cwd(), ".build");
const sqlPath = path.join(outDir, "d1.sql");
const sqlitePath = path.join(outDir, "d1.sqlite");

mkdirSync(outDir, { recursive: true });
rmSync(sqlPath, { force: true });
rmSync(sqlitePath, { force: true });

const tableArgs = TABLES.flatMap((table) => ["--table", table]);
execFileSync("npx", ["wrangler", "d1", "export", DATABASE_NAME, "--remote", "--output", sqlPath, ...tableArgs], {
  stdio: "inherit",
  shell: process.platform === "win32",
});

const db = new DatabaseSync(sqlitePath);
try {
  // 書き出しは DB 内の順で並び、参照先の表より先に参照元の行が来る。node:sqlite は外部キーを既定で確かめるため外す
  db.exec("PRAGMA foreign_keys = OFF");
  db.exec(readFileSync(sqlPath, "utf8"));
  for (const statement of SCRUB) db.exec(statement);
  db.exec("VACUUM");
} finally {
  db.close();
  // 機微な列を消す前の値が残っているので、SQL の書き出しは必ず消す
  rmSync(sqlPath, { force: true });
}
console.log(`[snapshot-d1] ${sqlitePath}`);
