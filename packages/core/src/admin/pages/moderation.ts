import { count, eq } from "drizzle-orm";
import { projects, reports, scanAppeals, users } from "@modparks/core/db/schema";
import { countReports, listReports } from "@modparks/core/reports/adminList";
import { getScanLogCounts, getScanLogs, getTopScanFindings, SCAN_LOG_PAGE_SIZE, type ScanLogFilter } from "@modparks/core/scan/logQueries";
import { countTrustList, getTrustDetail, getTrustDistribution, getTrustList, TRUST_PAGE_SIZE, type TrustFilter } from "@modparks/core/trust/adminQueries";
import { tierFromScore } from "@modparks/core/trust/score";
import { type AdminPageContext, pageWindow } from "./context";

/** 管理画面のうち、入口の統計・通報・スキャン・信頼スコアのページの表示データ */

export async function dashboardPage({ admin: { db } }: AdminPageContext) {
  const [rep, app, usr, prj] = await Promise.all([
    db.select({ value: count() }).from(reports).where(eq(reports.status, "pending")).get(),
    db.select({ value: count() }).from(scanAppeals).where(eq(scanAppeals.status, "pending")).get(),
    db.select({ value: count() }).from(users).get(),
    db.select({ value: count() }).from(projects).get(),
  ]);
  return {
    pendingReports: rep?.value ?? 0, pendingAppeals: app?.value ?? 0,
    totalUsers: usr?.value ?? 0, totalProjects: prj?.value ?? 0,
  };
}

const REPORTS_PER_PAGE = 20;

export async function reportsPage({ admin: { db }, query }: AdminPageContext) {
  const { page, limit, offset } = pageWindow(query, REPORTS_PER_PAGE);
  const [rows, totalCount] = await Promise.all([listReports(db, Math.min(limit, 100), offset), countReports(db)]);
  return { reports: rows, totalCount, page, limit: Math.min(limit, 100) };
}

const SCAN_FILTERS: ScanLogFilter[] = ["all", "pending", "clean", "suspicious", "malicious", "skipped", "failed"];
const TRUST_FILTERS: TrustFilter[] = ["all", "restricted", "new", "member", "trusted", "veteran", "frozen", "overridden"];

/** 未知の値で意図しない一覧を出さないよう、既知の値以外は "all" へ倒す */
function pick<T extends string>(raw: string | null, known: readonly T[]): T {
  return known.includes(raw as T) ? (raw as T) : known[0];
}

export async function scansPage({ admin: { db }, query }: AdminPageContext) {
  const filter = pick(query.get("status"), SCAN_FILTERS);
  const { page } = pageWindow(query, SCAN_LOG_PAGE_SIZE);
  const [rows, counts, topFindings] = await Promise.all([getScanLogs(db, filter, page), getScanLogCounts(db), getTopScanFindings(db)]);
  return { filters: SCAN_FILTERS, filter, page, pageSize: SCAN_LOG_PAGE_SIZE, rows, counts, topFindings };
}

export async function trustPage({ admin: { db }, query }: AdminPageContext) {
  const filter = pick(query.get("status"), TRUST_FILTERS);
  const { page } = pageWindow(query, TRUST_PAGE_SIZE);
  const search = query.get("q") ?? undefined;
  const [rows, distribution, totalCount] = await Promise.all([
    getTrustList(db, filter, page, search), getTrustDistribution(db), countTrustList(db, filter, search),
  ]);
  return { filters: TRUST_FILTERS, filter, page, pageSize: TRUST_PAGE_SIZE, rows, distribution, totalCount };
}

/** 上書き中に導出値との食い違いを見せるため、スコアからの導出段階も返す。対象が無ければ null */
export async function trustDetailPage({ admin: { db }, query }: AdminPageContext) {
  const detail = await getTrustDetail(db, query.get("userId") ?? "");
  if (!detail) return { detail: null, derived: null };
  return { detail, derived: tierFromScore(detail.score) };
}
