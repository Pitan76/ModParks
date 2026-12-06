import { and, desc, eq, ne } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { ideas, posts, userProfiles, users } from "@modparks/core/db/schema";
import { getProjects } from "@modparks/core/queries/projectQuery";
import { listUserCollections } from "@modparks/core/queries/collections";
import { pickProjectCardFields } from "@modparks/core/queries/projectCardFields";
import { ideaSelection } from "./ideaSelection";

/** 未公開分は管理画面へ誘導する前提で、一覧に出す上限を設ける */
const OWNER_EXTRAS_LIMIT = 50;

/**
 * プロフィールを本人が見たときに足す、未公開（下書き・非公開・限定公開）のプロジェクト・アイデア・リスト。
 * 公開分はページの HTML にあるので、ここでは未公開分だけを返す。
 */
export async function getProfileOwnerExtras(db: Database, userId: string, locale?: string) {
  const [projectRows, ideaRows, lists] = await Promise.all([
    getProjects(db, { authorId: userId, limit: 200, locale }),
    db.select(ideaSelection()).from(posts)
      .innerJoin(ideas, eq(ideas.id, posts.id))
      .innerJoin(users, eq(posts.authorId, users.id))
      .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
      .where(and(eq(posts.authorId, userId), ne(posts.visibility, "public")))
      .orderBy(desc(posts.createdAt)).limit(OWNER_EXTRAS_LIMIT).all(),
    listUserCollections(db, userId, userId),
  ]);
  return {
    projects: projectRows.filter((p) => p.visibility !== "public").slice(0, OWNER_EXTRAS_LIMIT).map(pickProjectCardFields),
    ideas: ideaRows,
    lists: lists.filter((l) => l.visibility !== "public"),
  };
}
