import { favorites } from "@modparks/core/db/schema";
import { eq, sql } from "drizzle-orm";
import { getProjectDependencies, getProjectDependents } from "@modparks/core/queries/dependency";
import { mergeDependencyEntries, mergeDependentEntries } from "@/lib/dependencies/merge";
import { getPublicProjectMedia } from "@modparks/core/queries/projectMedia";
import type { Database } from "@/lib/db";

/**
 * プロジェクト詳細ページの本文が必要とする周辺データ（お気に入り数・依存関係・メディア）をまとめて取得する。
 * 閲覧者によって変わる値（お気に入り済みか・購読・編集できるか）はここでは読まない。
 * ページの HTML を誰が見ても同じにする（ビルド時に生成する）ためで、それらはブラウザが API から取る。
 */
export async function loadProjectDetailPageData(db: Database, project: { id: string }) {
  const [favoritesData, dependencies, dependents, media] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(favorites).where(eq(favorites.postId, project.id)).get(),
    // バージョン限定の依存もタブに出す（どのバージョン向けかはカード側で示す）
    getProjectDependencies(db, project.id, true),
    getProjectDependents(db, project.id),
    getPublicProjectMedia(db, project.id),
  ]);
  return {
    favoritesCount: favoritesData?.count || 0,
    dependencies: mergeDependencyEntries(dependencies),
    dependents: mergeDependentEntries(dependents),
    media,
    featuredMedia: media.filter((m) => m.featured),
  };
}
