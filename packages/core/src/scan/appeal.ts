import { touchProjects } from "@modparks/core/projects/touch";
import { and, eq } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import type { Database } from "@modparks/core/db/client";
import { scanAppeals, versions } from "@modparks/core/db/schema";
import { findProjectPostById } from "@modparks/core/queries/post";
import { canEditProject } from "@modparks/core/projects/access";

/** 異議の理由の上限。管理画面で読み切れる長さに抑える */
export const REASON_MAX_LENGTH = 2000;

/**
 * スキャン判定への異議を作者が申請する。
 *
 * suspicious / malicious 判定のバージョンにのみ申請でき、同一バージョンに保留中の申請が
 * 既にある場合は重複を許さない。戻り値と例外は移設前の Server Action と同じ。
 * @returns 成功時はプロジェクトの slug（呼び出し側のキャッシュ無効化に使う）
 */
export async function createScanAppeal(db: Database, userId: string, versionId: string, rawReason: string | null) {
  const reason = rawReason?.trim();
  if (!reason) return { error: "reasonRequired" };

  const version = await db.select().from(versions).where(eq(versions.id, versionId)).get();
  if (!version) return { error: "notFound" };

  const project = await findProjectPostById(db, version.projectId);
  if (!project) return { error: "notFound" };
  if (!(await canEditProject(db, project, userId))) throw new Error("Forbidden");

  if (version.scanStatus !== "suspicious" && version.scanStatus !== "malicious") return { error: "notAppealable" };

  const existing = await db.select({ id: scanAppeals.id }).from(scanAppeals)
    .where(and(eq(scanAppeals.versionId, versionId), eq(scanAppeals.status, "pending"))).get();
  if (existing) return { error: "alreadyPending" };

  await db.insert(scanAppeals).values({ id: createId(), reason: reason.slice(0, REASON_MAX_LENGTH), versionId, appellantId: userId }).run();
  await touchProjects(db, [project.id]);
  return { success: true, projectSlug: project.slug };
}
