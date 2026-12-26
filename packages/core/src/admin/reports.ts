import { touchIdea } from "@modparks/core/ideas/touch";
import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { reports, posts, users, comments } from "@modparks/core/db/schema";
import { recordModerationAudit } from "@modparks/core/services/moderationAudit";
import { applyReportRejected, applyReportUpheld } from "@modparks/core/services/trustModeration";
import { toggleUserSuspension } from "@modparks/core/admin/users";
import type { AdminContext } from "@modparks/core/admin/context";

/** 通報の処理（管理画面）。戻り値は移設前の Server Action と同じ */

export type ReportStatus = "resolved" | "dismissed";

/**
 * 通報の処理結果を信頼ポイントへ反映する。
 * 信頼ポイントの記録が失敗しても通報の処理自体は成立させたいので、ここで握る。
 */
async function applyReportTrust(db: Database, report: typeof reports.$inferSelect, status: ReportStatus, penalizeReporter: boolean) {
  try {
    if (status === "resolved") await applyReportUpheld(db, report);
    else await applyReportRejected(db, report, { penalizeReporter });
  } catch (e) {
    console.error("Failed to apply trust events for report:", report.id, e);
  }
}

/** @param penalizeReporter 却下時に通報者を減点するか。既定は減点しない（→ memo/TRUST_CREDIT.md 3.2） */
export async function updateReportStatus({ db, adminId }: AdminContext, reportId: string, status: ReportStatus, penalizeReporter = false) {
  const report = await db.select().from(reports).where(eq(reports.id, reportId)).get();
  if (!report) return { success: false };

  await db.update(reports).set({ status }).where(eq(reports.id, reportId)).run();
  await applyReportTrust(db, report, status, penalizeReporter);
  await recordModerationAudit(db, status === "resolved" ? "report_resolve" : "report_dismiss", reportId, adminId);
  return { success: true };
}

/** 問題のあるプロジェクト/アイデアを非公開(draft)にする。公開範囲は posts が持つので両方同じ経路 */
export async function unpublishPost({ db, adminId }: AdminContext, postId: string) {
  await db.update(posts).set({ visibility: "draft", updatedAt: new Date() }).where(eq(posts.id, postId)).run();
  await recordModerationAudit(db, "post_unpublish", postId, adminId);
  return { success: true };
}

export async function deleteReportedComment({ db, adminId }: AdminContext, commentId: string) {
  const deleted = await db.delete(comments).where(eq(comments.id, commentId)).returning({ postId: comments.postId }).get();
  if (deleted) await touchIdea(db, deleted.postId);
  await recordModerationAudit(db, "report_resolve", commentId, adminId);
  return { success: true };
}

/** 通報されたユーザーを凍結する。既に凍結中なら何もしない（トグルで解除してしまわないように） */
export async function suspendReportedUser(admin: AdminContext, targetUserId: string) {
  const user = await admin.db.select().from(users).where(eq(users.id, targetUserId)).get();
  if (user && !user.suspendedAt) await toggleUserSuspension(admin, targetUserId);
  return { success: true };
}
