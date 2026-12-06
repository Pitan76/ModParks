import { eq, getTableColumns } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { versions } from "@modparks/core/db/schema";
import { displayDownloadsSql } from "@modparks/core/queries/versionList";
import { getProjectBySlug } from "@modparks/core/queries/projectQuery";
import { getVersionDependencies } from "@modparks/core/queries/dependency";
import { mergeDependencyEntries } from "@modparks/core/dependencies/merge";
import { getLatestScanAppeal } from "@modparks/core/scan/appealQueries";
import { canEditProject } from "@modparks/core/projects/access";
import { isListedVisibility } from "./projectDetail";

/** 累積カウンタに未反映のダウンロードを足して、一覧と同じ数字を出す */
export function getVersionById(db: Database, versionId: string) {
  return db.select({ ...getTableColumns(versions), downloads: displayDownloadsSql })
    .from(versions).where(eq(versions.id, versionId)).get();
}

/** バージョン詳細ページの本文。閲覧者によって変わる値（編集できるか・ダウンロード可否）はブラウザが API から取る */
export async function loadVersionDetail(db: Database, slug: string, versionId: string) {
  const [project, version, appeal] = await Promise.all([
    getProjectBySlug(db, slug), getVersionById(db, versionId), getLatestScanAppeal(db, versionId),
  ]);
  if (!project || !version) return null;
  // このバージョンに効く依存（バージョン限定 + プロジェクト全体）
  const dependencies = mergeDependencyEntries(await getVersionDependencies(db, project.id, version.id));
  return {
    project: { id: project.id, slug: project.slug, title: project.title, visibility: project.visibility, authorId: project.authorId, updatedAt: project.updatedAt },
    version,
    appeal: appeal ? { status: appeal.status, reviewNote: appeal.reviewNote } : null,
    dependencies,
  };
}

export type VersionDetailData = NonNullable<Awaited<ReturnType<typeof loadVersionDetail>>>;
export type VersionDetailResult = { status: "ok"; data: VersionDetailData } | { status: "notFound" };

/**
 * HTML の無いバージョンのページ（下書き・非公開のプロジェクト・ビルド後の新規）をブラウザで出すための本文。
 * 下書き・非公開のプロジェクトは編集できる人にだけ返す。
 */
export async function versionDetailPage(db: Database, slug: string, versionId: string, userId: string | null): Promise<VersionDetailResult> {
  const data = await loadVersionDetail(db, slug, versionId);
  if (!data) return { status: "notFound" };
  if (isListedVisibility(data.project.visibility)) return { status: "ok", data };
  if (userId && await canEditProject(db, data.project, userId)) return { status: "ok", data };
  return { status: "notFound" };
}
