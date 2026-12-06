import { count, desc, eq, or } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Database } from "@modparks/core/db/client";
import { comments, posts, reports, userProfiles, users } from "@modparks/core/db/schema";

/** 管理画面の通報一覧の総件数 */
export async function countReports(db: Database): Promise<number> {
  const result = await db.select({ count: count() }).from(reports).get();
  return result?.count ?? 0;
}

const reportedUser = alias(users, "reported_user");
const reportedUserProfile = alias(userProfiles, "reported_user_profile");
const reporter = alias(users, "reporter");
const reporterProfile = alias(userProfiles, "reporter_profile");
const commentParentPost = alias(posts, "comment_parent_post");

/** 通報対象はプロジェクト・アイデアどちらも posts にあるため、同じ列を両方の名前で返す */
const reportColumns = {
  report: reports,
  project: { id: posts.id, slug: posts.slug, name: posts.title },
  idea: { id: posts.id, slug: posts.slug, name: posts.title },
  comment: {
    id: comments.id, content: comments.content, postId: comments.postId,
    postKind: commentParentPost.kind, postSlug: commentParentPost.slug, postTitle: commentParentPost.title,
  },
  reportedUser: { id: reportedUser.id, username: reportedUserProfile.username, displayName: reportedUserProfile.displayName },
  reporter: { username: reporterProfile.username, displayName: reporterProfile.displayName },
};

/** 管理画面の通報一覧（新しい順）。対象と通報者を結合して返す */
export async function listReports(db: Database, limit: number, offset: number) {
  return db.select(reportColumns)
    .from(reports)
    .leftJoin(posts, or(eq(reports.projectId, posts.id), eq(reports.ideaId, posts.id)))
    .leftJoin(comments, eq(reports.commentId, comments.id))
    .leftJoin(commentParentPost, eq(comments.postId, commentParentPost.id))
    .leftJoin(reportedUser, eq(reports.userId, reportedUser.id))
    .leftJoin(reportedUserProfile, eq(reportedUser.id, reportedUserProfile.userId))
    .innerJoin(reporter, eq(reports.reporterId, reporter.id))
    .leftJoin(reporterProfile, eq(reporter.id, reporterProfile.userId))
    .orderBy(desc(reports.createdAt))
    .limit(limit)
    .offset(offset)
    .all();
}
