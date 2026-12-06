import { favorites } from "@modparks/core/db/schema";
import { eq, sql } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { getProjectDependencies, getProjectDependents } from "@modparks/core/queries/dependency";
import { mergeDependencyEntries, mergeDependentEntries } from "@modparks/core/dependencies/merge";
import { getPublicProjectMedia } from "@modparks/core/queries/projectMedia";
import { getProjectBySlug } from "@modparks/core/queries/projectQuery";
import { resolveDisplayContent } from "@modparks/core/translation/display";
import { canEditProject } from "@modparks/core/projects/access";

type ProjectRow = NonNullable<Awaited<ReturnType<typeof getProjectBySlug>>>;

/** 誰でも見られる公開範囲（unlisted は一覧に出ないだけで public と同等） */
export const isListedVisibility = (v: string) => v === "public" || v === "unlisted";

/**
 * プロジェクト詳細ページの本文が必要とする値をまとめて取得する。
 * 閲覧者によって変わる値（お気に入り済みか・購読・編集できるか）はここでは読まない。
 * ページの HTML を誰が見ても同じにする（ビルド時に生成する）ためで、それらはブラウザが API から取る。
 */
export async function loadProjectDetail(db: Database, project: ProjectRow, locale: string) {
  const [favoritesData, dependencies, dependents, media, display] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(favorites).where(eq(favorites.postId, project.id)).get(),
    // バージョン限定の依存もタブに出す（どのバージョン向けかはカード側で示す）
    getProjectDependencies(db, project.id, true),
    getProjectDependents(db, project.id),
    getPublicProjectMedia(db, project.id),
    // 表示ロケールの訳文があれば差し替える。cached は原文のまま返り、閲覧者の操作でクライアント側に差し込まれる
    resolveDisplayContent(db, project, locale),
  ]);
  return {
    project,
    favoritesCount: favoritesData?.count || 0,
    dependencies: mergeDependencyEntries(dependencies),
    dependents: mergeDependentEntries(dependents),
    media,
    featuredMedia: media.filter((m) => m.featured),
    display,
  };
}

export type ProjectDetailData = Awaited<ReturnType<typeof loadProjectDetail>>;

export type ProjectDetailResult =
  | { status: "ok"; data: ProjectDetailData }
  | { status: "redirect"; slug: string }
  | { status: "notFound" };

/**
 * HTML の無いページ（下書き・非公開・ビルド後の新規）をブラウザで出すための詳細データ。
 * 下書き・非公開は編集できる人にだけ返し、それ以外には存在を明かさない。
 */
export async function projectDetailPage(db: Database, slug: string, locale: string, userId: string | null): Promise<ProjectDetailResult> {
  const project = await getProjectBySlug(db, slug);
  if (!project) return { status: "notFound" };
  if (project.redirectSlug) return { status: "redirect", slug: project.redirectSlug };
  if (!isListedVisibility(project.visibility) && !(userId && await canEditProject(db, project, userId))) return { status: "notFound" };
  return { status: "ok", data: await loadProjectDetail(db, project, locale) };
}
