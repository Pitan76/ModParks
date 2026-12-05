/**
 * 管理画面のコスト概要が使う集計。
 *
 * usage_daily を唯一の入力とし、含有枠との突き合わせまでを行う。
 */
import { desc, gte } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { usageDaily, type UsageDaily } from "@modparks/core/db/schema";
import { readAppSettings } from "../config/readSettings";
import {
  evaluateQuota,
  periodProgress,
  selectPeriodRows,
  toUsagePlan,
  worstLevel,
  type QuotaUsage,
  type UsageLevel,
  type UsagePlan,
} from "@modparks/core/usage/quota";
import { toEpochDay } from "./rollup";
import { readAnalyticsStatus, type AnalyticsStatus } from "./analyticsStatus";

/** 推移グラフに出す日数 */
const HISTORY_DAYS = 30;

/** 含有枠の確認がこの日数を超えて古ければ、確認を促す */
export const QUOTA_RECHECK_DAYS = 90;

export type UsageOverview = {
  plan: UsagePlan;
  /** Cloudflare の実測値による消費と枠。判定はこれを使う */
  requests: QuotaUsage;
  /** 実測値が1日も取得できていないか。トークン未設定ならこうなる */
  measurementMissing: boolean;
  /** 最後の取得試行の結果。null は一度も試していない（Cron 未実行など） */
  analyticsStatus: AnalyticsStatus | null;
  /** ddos_slices 由来のリクエスト数。傾向の参考値で、実測より少なく出る */
  sampledRequests: number;
  /** 実測値のうち ModParks 由来のぶん。null は未取得（内訳の取得前に書かれた行） */
  ownRequests: number | null;
  /** 期間内のダウンロード数（計上の可否を問わない） */
  downloads: number;
  /** 実際に統計へ計上したダウンロード数 */
  downloadsCounted: number;
  /** Bot と判定されたリクエスト数 */
  botRequests: number;
  /** Bot と判定されたダウンロード数 */
  botDownloads: number;
  /** 期間の経過割合 */
  progress: number;
  level: UsageLevel;
  /** 日次の推移。古い順 */
  history: UsageDaily[];
  /** 含有枠と単価の確認が古い、または未確認か */
  quotaStale: boolean;
  /** 設定フォームの初期値 */
  settings: {
    usagePlan: UsagePlan;
    usageQuotaRequests: number;
    usageBudgetJpy: number;
  };
};

function sum(rows: UsageDaily[], pick: (row: UsageDaily) => number): number {
  return rows.reduce((total, row) => total + pick(row), 0);
}

/**
 * コスト概要をまとめて取得する。
 *
 * 直近 30 日ぶんだけを読み、期間の切り出しは JS 側で行う。
 * 行数が高々 30 なので、プランごとに SQL を分けるより単純になる。
 *
 * @param kv アプリ設定と取得状況の読み出し元
 */
export async function getUsageOverview(db: Database, kv: KVNamespace): Promise<UsageOverview> {
  const settings = await readAppSettings(kv);
  const today = toEpochDay();

  const analyticsStatus = await readAnalyticsStatus(kv);

  const history = await db
    .select()
    .from(usageDaily)
    .where(gte(usageDaily.date, today - HISTORY_DAYS))
    .orderBy(desc(usageDaily.date))
    .all();

  const plan = toUsagePlan(settings.usagePlan);
  const periodRows = selectPeriodRows(history, plan, today);
  const progress = periodProgress(plan);

  const measuredRows = periodRows.filter((row) => row.cfRequests !== null);
  // 内訳は実測値より後から入ったため、取得済みの行だけを対象にする
  const ownRows = periodRows.filter((row) => row.cfRequestsOwn !== null);
  const requests = evaluateQuota(
    sum(measuredRows, (row) => row.cfRequests ?? 0),
    settings.usageQuotaRequests,
    plan,
    progress
  );

  return {
    plan,
    requests,
    measurementMissing: measuredRows.length === 0,
    analyticsStatus,
    sampledRequests: sum(periodRows, (row) => row.requests),
    ownRequests: ownRows.length > 0 ? sum(ownRows, (row) => row.cfRequestsOwn ?? 0) : null,
    downloads: sum(periodRows, (row) => row.downloads),
    downloadsCounted: sum(periodRows, (row) => row.downloadsCounted),
    botRequests: sum(periodRows, (row) => row.botRequests),
    botDownloads: sum(periodRows, (row) => row.botDownloads),
    progress,
    level: worstLevel([requests.level]),
    history: [...history].reverse(),
    quotaStale: settings.usageQuotaCheckedDay === 0
      || today - settings.usageQuotaCheckedDay > QUOTA_RECHECK_DAYS,
    settings: {
      usagePlan: plan,
      usageQuotaRequests: settings.usageQuotaRequests,
      usageBudgetJpy: settings.usageBudgetJpy,
    },
  };
}
