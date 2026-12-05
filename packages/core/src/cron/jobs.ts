import { eq, isNotNull, or } from "drizzle-orm";
import type { Database } from "../db/client";
import { posts, projects, userSettings } from "../db/schema";
import { toProjectPost } from "../queries/postRow";
import { syncExternalDownloads } from "../projects/externalDownloads";
import { purgeExpiredRateLimits } from "../rate-limit";
import { rollupDownloadCounts } from "../download/counter";
import { rollupRecentUsage } from "../usage/rollup";
import { evaluateUsageAlert } from "../usage/alert";
import type { AnalyticsEnv } from "../usage/analytics";
import { describeError } from "../errors/describe";
import { cleanupOldNotifications } from "../services/notificationCleanup";
import { syncTrustForActiveUsers } from "../services/trustAttributes";
import { syncVersionCleanCredits } from "../services/trustActivity";
import { recomputeStaleTrust } from "../services/trust";
import { notifyStalledReports } from "../services/trustReportQueue";

/**
 * 定期実行の本体。
 *
 * Next のルートハンドラと modparks-api の scheduled の両方から呼ぶため、
 * バインディングと資格情報はすべて引数で受け取る。
 */

/** Cron が使う資源一式 */
export type CronContext = {
  db: Database;
  kv: KVNamespace;
  analytics: AnalyticsEnv;
  /** 管理者通知の宛先。未設定なら通知しない */
  webhookUrl?: string;
  curseforgeApiKey?: string;
};

/** 外部同期の間隔。これより古いものだけを対象にする */
const SYNC_STALE_MS = 3 * 24 * 60 * 60 * 1000;

/** 1 回で同期する上限。外部 API の待ちで実行時間を使い切らないため */
const SYNC_BATCH = 10;

/** 外部連携していて、最後の同期から間が空いたプロジェクト */
async function findStaleLinkedProjects(db: Database) {
  const staleBefore = Date.now() - SYNC_STALE_MS;
  // 同期時刻は JSON 列の中にあり SQL で絞りにくいため、連携済みのものを取って JS で絞る
  const rows = await db
    .select({ post: posts, project: projects })
    .from(posts)
    .innerJoin(projects, eq(projects.id, posts.id))
    .where(or(isNotNull(projects.modrinthId), isNotNull(projects.curseforgeId)))
    .all();

  return rows
    .filter(({ project }) => ((project.externalDownloads as Record<string, number> | undefined)?.lastSyncedAt || 0) < staleBefore)
    .map(({ post, project }) => toProjectPost({ posts: post, projects: project }))
    .slice(0, SYNC_BATCH);
}

/** 1 件ずつ同期する。1 件の失敗で残りを止めない */
async function syncProjects(ctx: CronContext, targets: Awaited<ReturnType<typeof findStaleLinkedProjects>>) {
  const results = [];
  for (const project of targets) {
    try {
      const settings = await ctx.db.query.userSettings.findFirst({ where: eq(userSettings.userId, project.authorId) });
      await syncExternalDownloads(ctx.db, project, settings?.modrinthApiKey, ctx.curseforgeApiKey);
      results.push({ id: project.id, slug: project.slug, status: "success" });
    } catch (err: unknown) {
      const reason = describeError(err);
      console.error(`[CRON] Failed to sync project ${project.id}:`, reason);
      results.push({ id: project.id, slug: project.slug, status: "error", error: reason });
    }
  }

  return results;
}

/** 毎時のバッチ。集計の反映と外部サービスとの同期 */
export async function runHourlySync(ctx: CronContext) {
  await purgeExpiredRateLimits(ctx.db);

  // 外部同期が失敗しても累積カウンタは反映したいので、先に済ませる
  const rolledUpDownloads = await rollupDownloadCounts(ctx.db);

  // 利用量の集計は計上済みの件数を読むため、ダウンロード反映の後に置く
  await rollupRecentUsage(ctx.db, ctx.kv, ctx.analytics);
  const alerted = await evaluateUsageAlert(ctx.db, ctx.kv, ctx.webhookUrl);

  const results = await syncProjects(ctx, await findStaleLinkedProjects(ctx.db));

  return { rolledUpDownloads, alerted, syncedCount: results.length, results };
}

/** スコアは減衰で動くため、イベントがなくても 1 日 1 回は作り直す */
const TRUST_STALE_HOURS = 24;

/**
 * 信頼ポイントの日次バッチ。
 *
 * 加点は「起きた瞬間に積む」のではなく、ここで現在の状態を見て足りない分を積む。
 * 記録は冪等なので、実行が飛んでも次回に自動で埋まる。
 */
export async function runTrustSync(ctx: CronContext) {
  const users = await syncTrustForActiveUsers(ctx.db);
  const versionsCredited = await syncVersionCleanCredits(ctx.db);
  const recomputed = await recomputeStaleTrust(ctx.db, new Date(Date.now() - TRUST_STALE_HOURS * 3600_000));
  // 判断は人間に残すため、キューが放置されていないかをここで見る
  const stalledReports = await notifyStalledReports(ctx.db, ctx.webhookUrl);

  return { users, versionsCredited, recomputed, stalledReports };
}

/** 日次の掃除。1 回の量には上限があり、消しきれない分は翌日に持ち越す */
export async function runCleanup(ctx: CronContext) {
  return { notifications: await cleanupOldNotifications(ctx.db) };
}
