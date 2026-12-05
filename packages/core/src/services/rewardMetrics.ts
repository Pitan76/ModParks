/**
 * 還元の配分根拠になる日次メトリクスの書き込み。
 *
 * ダウンロードの記録は本体と modparks-api の両方から呼ぶため、環境に依存しない部分をここに置く。
 */
import { sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { projectMetricDaily } from "../db/schema";

/** 閲覧者の区分。プレミアム購読の導入時にここを実装へ差し替える */
export type ViewerTier = "free" | "premium";

/** UTC 基準の epoch day */
function toEpochDay(at: Date = new Date()): number {
  return Math.floor(at.getTime() / 86_400_000);
}

/**
 * 閲覧者の区分を解決する。
 * プレミアム購読が未実装の間は全員 free 扱いで、広告プールの配分対象になる。
 */
export function resolveViewerTier(): ViewerTier {
  return "free";
}

/**
 * 日次メトリクスに 1 件加算する。
 * 集計の失敗でページ表示やダウンロードを巻き戻さないよう、呼び出し側で例外を握る。
 */
export async function incrementMetric(db: Database,
  projectId: string,
  column: "pageViews" | "downloads",
  tier: ViewerTier
): Promise<void> {
  const date = toEpochDay();
  const isView = column === "pageViews";

  await db
    .insert(projectMetricDaily)
    .values({
      projectId,
      date,
      viewerTier: tier,
      pageViews: isView ? 1 : 0,
      downloads: isView ? 0 : 1,
    })
    .onConflictDoUpdate({
      target: [projectMetricDaily.projectId, projectMetricDaily.date, projectMetricDaily.viewerTier],
      set: isView
        ? { pageViews: sql`${projectMetricDaily.pageViews} + 1` }
        : { downloads: sql`${projectMetricDaily.downloads} + 1` },
    })
    .run();
}

/**
 * ダウンロードを記録する。
 *
 * 呼び出し側で既存のダウンロードカウンタと同じ重複排除を通しているため、
 * ここでは追加の除外判定を行わない。
 */
export async function recordProjectDownload(db: Database, projectId: string): Promise<void> {
  try {
    await incrementMetric(db, projectId, "downloads", resolveViewerTier());
  } catch (err) {
    console.error("[REWARD] Failed to record project download:", err);
  }
}
