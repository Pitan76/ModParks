import { and, eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { favorites, projectMembers, projectSubscriptions, userSettings } from "@modparks/core/db/schema";
import { isAdminUser } from "@modparks/core/auth/roles";
import { findProjectPostById } from "@modparks/core/queries/post";
import { checkRateLimit } from "@modparks/core/rate-limit";
import { incrementMetric, resolveViewerTier } from "@modparks/core/services/rewardMetrics";
import { ANONYMOUS_PROJECT_VIEWER, type ProjectViewer } from "./types";

export { ANONYMOUS_PROJECT_VIEWER, type ProjectViewer };

/** 未ログインのお気に入りはブラウザの Cookie にあるため、ここでは見ない。プロジェクトが無ければ null */
export async function getProjectViewer(db: Database, projectId: string, userId: string | null): Promise<ProjectViewer | null> {
  const project = await findProjectPostById(db, projectId);
  if (!project) return null;
  if (!userId) return ANONYMOUS_PROJECT_VIEWER;

  const [favorite, subscription, member, settings, isAdmin] = await Promise.all([
    db.select({ id: favorites.postId }).from(favorites).where(and(eq(favorites.postId, projectId), eq(favorites.userId, userId))).get(),
    db.select({ id: projectSubscriptions.projectId }).from(projectSubscriptions)
      .where(and(eq(projectSubscriptions.projectId, projectId), eq(projectSubscriptions.userId, userId))).get(),
    db.select({ id: projectMembers.userId }).from(projectMembers).where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId))).get(),
    db.select({ format: userSettings.defaultCommentBodyFormat }).from(userSettings).where(eq(userSettings.userId, userId)).get(),
    isAdminUser(db, userId),
  ]);
  const isOwner = project.authorId === userId;
  return {
    userId, isOwner, canEdit: isOwner || !!member || isAdmin,
    isFavorited: !!favorite, isSubscribed: !!subscription, defaultCommentBodyFormat: settings?.format ?? "markdown",
  };
}

/** 同一 IP からの閲覧を 1 日 1 回だけ数えるための窓 */
const VIEW_DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * 還元の配分に使う閲覧数を記録する。公開プロジェクトだけを数え、作者・メンバー・管理者の閲覧は
 * 自演を配分に反映させないため数えない。同一 IP からは 1 日 1 回のみ計上する。
 */
export async function recordProjectView(db: Database, projectId: string, userId: string | null, clientIp: string): Promise<void> {
  const project = await findProjectPostById(db, projectId);
  if (!project || project.visibility !== "public") return;
  if (userId && (await getProjectViewer(db, projectId, userId))?.canEdit) return;

  const dedupe = await checkRateLimit(db, `rwview:${projectId}`, 1, VIEW_DEDUPE_WINDOW_MS, undefined, clientIp);
  if (!dedupe.success) return;
  await incrementMetric(db, projectId, "pageViews", resolveViewerTier());
}
