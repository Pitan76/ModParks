import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { collections, posts, userProfiles, users, versions } from "@modparks/core/db/schema";

/**
 * 静的書き出しで HTML を作るパスの一覧。誰でも見られるもの（public・unlisted）だけを返す。
 * 下書き・非公開はビルドに含めず、空の画面（_）からブラウザが API で取る。
 */
const LISTED = ["public", "unlisted"] as const;

export async function listedProjectSlugs(db: Database) {
  const rows = await db.select({ slug: posts.slug }).from(posts)
    .where(and(eq(posts.kind, "project"), inArray(posts.visibility, LISTED))).all();
  return rows.map((r) => r.slug);
}

export async function listedVersionPaths(db: Database) {
  return db.select({ slug: posts.slug, versionId: versions.id }).from(versions)
    .innerJoin(posts, eq(posts.id, versions.projectId))
    .where(and(eq(posts.kind, "project"), inArray(posts.visibility, LISTED))).all();
}

export async function listedIdeaSlugs(db: Database) {
  const rows = await db.select({ slug: posts.slug }).from(posts)
    .where(and(eq(posts.kind, "idea"), inArray(posts.visibility, LISTED))).all();
  return rows.map((r) => r.slug);
}

export async function listedCollectionIds(db: Database) {
  const rows = await db.select({ id: collections.id }).from(collections)
    .where(inArray(collections.visibility, LISTED)).all();
  return rows.map((r) => r.id);
}

/** 退会済みは除く（停止・無効化はページ側でその旨を出すので含める） */
export async function activeUsernames(db: Database) {
  const rows = await db.select({ username: userProfiles.username }).from(userProfiles)
    .innerJoin(users, eq(users.id, userProfiles.userId)).where(isNull(users.deletedAt)).all();
  return rows.flatMap((r) => (r.username ? [r.username] : []));
}
