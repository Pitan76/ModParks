import { touchProjects } from "@modparks/core/projects/touch";
import { and, eq, inArray, type SQL } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { posts, projects } from "@modparks/core/db/schema";
import { recordDeletion } from "@modparks/core/backup/tombstone";
import type { ActionResult } from "@modparks/core/actionResult";
import type { ServerErrorTranslator } from "@modparks/core/i18n/serverErrors";

/**
 * プロジェクト管理画面の一括操作（公開範囲・削除・設定）。
 * Next の Server Action と modparks-api の両方から呼ぶ。戻り値は移設前の Server Action と同じ形。
 */

/** 操作する人。管理者かどうかは呼び出し側が確かめて渡す（Next はセッション、modparks-api は DB） */
export type BatchViewer = { userId: string; isAdmin: boolean };

export type BatchVisibility = "public" | "unlisted" | "private" | "draft";

/**
 * 一括操作の対象を絞る条件。管理者は指定された全件、それ以外は自分が作者のものだけ。
 * 更新系と削除系で条件がずれると片方だけ他人の投稿に届いてしまうため、1 箇所で作る。
 */
export function batchScope(viewer: BatchViewer, projectIds: string[]): SQL | undefined {
  if (viewer.isAdmin) return inArray(posts.id, projectIds);
  return and(inArray(posts.id, projectIds), eq(posts.authorId, viewer.userId));
}

export async function batchUpdateProjectStatus(db: Database, viewer: BatchViewer, projectIds: string[], status: BatchVisibility) {
  if (!projectIds.length) return { success: true };
  const conditions = batchScope(viewer, projectIds);

  // 下書きから出るものは、その時点を作成日時に付け直す（updateProject と同じ扱い）
  if (status !== "draft") {
    await db.update(posts).set({ createdAt: new Date() }).where(and(conditions, eq(posts.visibility, "draft"))).run();
  }
  await db.update(posts).set({ visibility: status, updatedAt: new Date() }).where(conditions).run();

  return { success: true };
}

export async function batchDeleteProjects(db: Database, viewer: BatchViewer, projectIds: string[]) {
  if (!projectIds.length) return { success: true };
  const conditions = batchScope(viewer, projectIds);

  const deletable = await db.select({ id: posts.id }).from(posts).where(conditions).all();
  // posts を削除すると projects は cascade で消える。逆向きに消すと posts が孤児になる
  await db.delete(posts).where(conditions).run();
  await recordDeletion(db, "posts", deletable.map((p: { id: string }) => p.id));

  return { success: true };
}

export type BatchProjectSettingsUpdates = {
  license?: string;
  discordWebhookUrl?: string | null;
  aiGenerated?: boolean;
  commentsEnabled?: boolean;
  recipesEnabled?: boolean;
};

/** 指定された項目だけを更新対象にする（undefined の項目は触らない） */
function pickDefined(updates: BatchProjectSettingsUpdates): Partial<typeof projects.$inferInsert> {
  const set: Partial<typeof projects.$inferInsert> = {};
  if (updates.license !== undefined) set.license = updates.license;
  if (updates.discordWebhookUrl !== undefined) set.discordWebhookUrl = updates.discordWebhookUrl;
  if (updates.aiGenerated !== undefined) set.aiGenerated = updates.aiGenerated;
  if (updates.commentsEnabled !== undefined) set.commentsEnabled = updates.commentsEnabled;
  if (updates.recipesEnabled !== undefined) set.recipesEnabled = updates.recipesEnabled;

  return set;
}

export async function batchUpdateProjectSettings(
  db: Database, t: ServerErrorTranslator, viewer: BatchViewer, projectIds: string[], updates: BatchProjectSettingsUpdates,
): Promise<ActionResult<{ successCount: number }>> {
  if (projectIds.length === 0) return { error: t("version.batch.noSelection") };

  const targets = await db.select({ id: posts.id }).from(posts).where(batchScope(viewer, projectIds)).all();
  if (targets.length === 0) return { error: t("common.forbidden") };

  const set = pickDefined(updates);
  if (Object.keys(set).length === 0) return { success: true, data: { successCount: 0 } };

  const targetIds = targets.map((p: { id: string }) => p.id);
  await db.update(projects).set(set).where(inArray(projects.id, targetIds)).run();
  await touchProjects(db, targetIds);
  return { success: true, data: { successCount: targetIds.length } };
}
