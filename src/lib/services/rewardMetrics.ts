/**
 * クリエイタ還元の日次メトリクス収集。
 *
 * projects.downloads は累積カウンタで期間差分が取れないため、
 * 配分計算に使う実測値をここで日単位に積む。
 *
 * 書き込みは重複排除を通過したイベントのみなので、
 * 件数はリクエスト数ではなくユニーク訪問者数の桁に収まる。
 */
import type { Database } from "@modparks/core/db/client";
import { incrementMetric, resolveViewerTier } from "@modparks/core/services/rewardMetrics";
import { checkRateLimit } from "@/lib/rate-limit";

/** 同一IPからの閲覧を 1日 1回だけ数えるための窓 */
const VIEW_DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * プロジェクトページの閲覧を記録する。
 *
 * 作者・メンバー・管理者の閲覧は自演を配分に反映させないため数えない。
 * 同一IPからは 1日 1回のみ計上する。
 *
 * レスポンス後の after() から呼ばれるため、headers() を読めない。
 * IP はレンダリング中に解決したものを受け取る。
 */
export async function recordProjectView(db: Database, projectId: string, isInsider: boolean, clientIp: string): Promise<void> {
  if (isInsider) return;

  try {
    const dedupe = await checkRateLimit(`rwview:${projectId}`, 1, VIEW_DEDUPE_WINDOW_MS, undefined, clientIp);
    if (!dedupe.success) return;

    await incrementMetric(db, projectId, "pageViews", resolveViewerTier());
  } catch (err) {
    console.error("[REWARD] Failed to record project view:", (err as Error)?.message, err);
  }
}

export { recordProjectDownload, resolveViewerTier, type ViewerTier } from "@modparks/core/services/rewardMetrics";
