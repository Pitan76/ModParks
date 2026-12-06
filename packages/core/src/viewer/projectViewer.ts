import { and, eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { favorites, projectMembers, projectSubscriptions, userSettings, versions } from "@modparks/core/db/schema";
import { isAdminUser } from "@modparks/core/auth/roles";
import { findProjectPostById } from "@modparks/core/queries/post";
import { checkRateLimit } from "@modparks/core/rate-limit";
import { incrementMetric, resolveViewerTier } from "@modparks/core/services/rewardMetrics";
import { isListedVisibility } from "@modparks/core/pages/public/projectDetail";
import { ANONYMOUS_PROJECT_VIEWER, type ProjectViewer } from "./types";

export { ANONYMOUS_PROJECT_VIEWER, type ProjectViewer };

/** 検出内容は攻撃の手がかりにもなるため、編集できる閲覧者にだけ返す。他のプロジェクトのバージョンは返さない */
async function scanFindingsOf(db: Database, projectId: string, versionId: string) {
  const row = await db.select({ findings: versions.scanFindings }).from(versions)
    .where(and(eq(versions.id, versionId), eq(versions.projectId, projectId))).get();
  return row?.findings ?? null;
}

/** バージョンのページで、そのバージョンが削除済みかを見る（書き出した HTML をブラウザが隠すため） */
async function versionExists(db: Database, projectId: string, versionId: string) {
  const row = await db.select({ id: versions.id }).from(versions)
    .where(and(eq(versions.id, versionId), eq(versions.projectId, projectId))).get();
  return !!row;
}

/**
 * 未ログインのお気に入りはブラウザの Cookie にあるため、ここでは見ない。
 * 無いプロジェクトと、編集できない閲覧者から見た下書き・非公開は null（書き出した HTML をブラウザが隠す）
 * @param versionId バージョンのページから呼ぶときに渡す（スキャンの検出内容を添える）
 */
export async function getProjectViewer(db: Database, projectId: string, userId: string | null, versionId?: string): Promise<ProjectViewer | null> {
  const project = await findProjectPostById(db, projectId);
  if (!project) return null;
  if (versionId && !await versionExists(db, projectId, versionId)) return null;
  const listed = isListedVisibility(project.visibility);
  const updatedAt = project.updatedAt.getTime();
  if (!userId) return listed ? { ...ANONYMOUS_PROJECT_VIEWER, updatedAt } : null;

  const [favorite, subscription, member, settings, isAdmin] = await Promise.all([
    db.select({ id: favorites.postId }).from(favorites).where(and(eq(favorites.postId, projectId), eq(favorites.userId, userId))).get(),
    db.select({ id: projectSubscriptions.projectId }).from(projectSubscriptions)
      .where(and(eq(projectSubscriptions.projectId, projectId), eq(projectSubscriptions.userId, userId))).get(),
    db.select({ id: projectMembers.userId }).from(projectMembers).where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId))).get(),
    db.select({ format: userSettings.defaultCommentBodyFormat }).from(userSettings).where(eq(userSettings.userId, userId)).get(),
    isAdminUser(db, userId),
  ]);
  const isOwner = project.authorId === userId;
  const canEdit = isOwner || !!member || isAdmin;
  if (!listed && !canEdit) return null;
  return {
    userId, isOwner, canEdit, updatedAt,
    isFavorited: !!favorite, isSubscribed: !!subscription, defaultCommentBodyFormat: settings?.format ?? "markdown",
    scanFindings: canEdit && versionId ? await scanFindingsOf(db, projectId, versionId) : null,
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
