import { sql } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { sha256Hex } from "@modparks/core/oauth/crypto";
import {
  activeUsernames, listedCollectionIds, listedIdeaSlugs, listedProjectSlugs, listedVersionPaths,
} from "@modparks/core/pages/public/staticPaths";

/**
 * 書き出した HTML と D1 の差を、Cron が安く確かめるための値。
 *
 * 更新のたびに印を付ける方式は、更新処理が多くの場所に散らばるため付け忘れが出る。
 * 代わりに D1 の状態そのものから値を作り、前回のビルド時の値と比べる。
 */
export type ContentState = {
  /** 書き出すパスの集合。公開・削除・非公開化で変わる（急ぎ） */
  paths: string;
  /** 本文の更新。編集・新しいバージョン・コメントなどで変わる（まとめてよい） */
  edits: string;
};

/** generateStaticParams と同じ関数から作るので、生成されるページの集合と食い違わない */
async function pathsFingerprint(db: Database) {
  const [projects, versions, ideas, lists, users] = await Promise.all([
    listedProjectSlugs(db), listedVersionPaths(db), listedIdeaSlugs(db), listedCollectionIds(db), activeUsernames(db),
  ]);
  const all = [
    ...projects.map((s) => `p:${s}`),
    ...versions.map((v) => `v:${v.slug}/${v.versionId}`),
    ...ideas.map((s) => `i:${s}`),
    ...lists.map((s) => `l:${s}`),
    ...users.map((s) => `u:${s}`),
  ].sort();
  return sha256Hex(all.join("\n"));
}

/** 更新日時の最大値と件数を 1 回の問い合わせで取る。件数は削除や更新日時を持たない表の変化を拾うため */
async function editsMarker(db: Database) {
  const row = await db.get<Record<string, number | null>>(sql`SELECT
    (SELECT max(updated_at) FROM posts) AS posts,
    (SELECT max(updated_at) FROM post_translations) AS translations,
    (SELECT max(updated_at) FROM collections) AS collections,
    (SELECT count(*) || ':' || max(created_at) FROM versions) AS versions,
    (SELECT count(*) FROM comments) AS comments,
    (SELECT count(*) FROM collection_items) AS items`);
  return Object.values(row ?? {}).join("|");
}

export async function readContentState(db: Database): Promise<ContentState> {
  const [paths, edits] = await Promise.all([pathsFingerprint(db), editsMarker(db)]);
  return { paths, edits };
}
