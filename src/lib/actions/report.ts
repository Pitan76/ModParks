import { getAdminDb } from "@/lib/auth-helpers";
import { reports, posts, users, userProfiles, comments } from "@modparks/core/db/schema";
import { count, eq, desc, or } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

/**
 * 管理者向け: 通報の総件数（サーバーコンポーネントから呼ぶ。処理の操作は lib/http/adminReportsApi.ts）
 * @throws Forbidden 管理者権限がない場合
 */
export async function getReportsCount(): Promise<number> {
  const { db } = await getAdminDb();
  const result = await db.select({ count: count() }).from(reports).get();
  return result?.count ?? 0;
}

/**
 * 管理者向け: 通報一覧
 * @returns 通報データ(report)と、対象プロジェクト(project)、通報者(reporter)の結合配列
 * @throws Forbidden 管理者権限がない場合
 */
export async function getReports(params: { limit?: number; offset?: number } = {}) {
  const { limit = 50, offset = 0 } = params;
  const { db } = await getAdminDb();

  const reportedUser = alias(users, "reported_user");
  const reportedUserProfile = alias(userProfiles, "reported_user_profile");
  const reporter = alias(users, "reporter");
  const reporterProfile = alias(userProfiles, "reporter_profile");
  const commentParentPost = alias(posts, "comment_parent_post");

  return await db
    .select({
      report: reports,
      project: {
        id: posts.id,
        slug: posts.slug,
        name: posts.title,
      },
      idea: {
        id: posts.id,
        slug: posts.slug,
        name: posts.title,
      },
      comment: {
        id: comments.id,
        content: comments.content,
        postId: comments.postId,
        postKind: commentParentPost.kind,
        postSlug: commentParentPost.slug,
        postTitle: commentParentPost.title,
      },
      reportedUser: {
        id: reportedUser.id,
        username: reportedUserProfile.username,
        displayName: reportedUserProfile.displayName,
      },
      reporter: {
        username: reporterProfile.username,
        displayName: reporterProfile.displayName,
      }
    })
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
