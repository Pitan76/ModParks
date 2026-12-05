import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { accounts, userProfiles, userTrust, users } from "@modparks/core/db/schema";
import { readRuntimeConfig } from "@modparks/core/runtime/config";
import { effectiveMode, normalizeFeatures } from "@modparks/core/runtime/features";
import { getUsageOverview, QUOTA_RECHECK_DAYS } from "@modparks/core/usage/overview";
import { getScanAppealCounts, getScanAppeals, type ScanAppealFilter } from "@modparks/core/scan/appealQueries";
import { type AdminPageContext, pageWindow } from "./context";

/** 管理画面のうち、運用モード・利用量・ユーザー・異議申請のページの表示データ */

export async function runtimePage({ settingsKv }: AdminPageContext) {
  const config = await readRuntimeConfig(settingsKv);
  return { mode: config.mode ?? { mode: "NORMAL" as const }, effective: effectiveMode(config), features: normalizeFeatures(config) };
}

/** 再確認の日数は文言に埋めるので一緒に返す（画面から DB を読むモジュールを import させないため） */
export async function usagePage({ admin: { db }, settingsKv }: AdminPageContext) {
  return { ...(await getUsageOverview(db, settingsKv)), quotaRecheckDays: QUOTA_RECHECK_DAYS };
}

const APPEAL_FILTERS: ScanAppealFilter[] = ["pending", "approved", "rejected", "all"];

/** 未知の status で意図しない一覧を出さないよう、既知の値以外は既定へ倒す */
export async function appealsPage({ admin: { db }, query }: AdminPageContext) {
  const raw = query.get("status") as ScanAppealFilter;
  const filter = APPEAL_FILTERS.includes(raw) ? raw : "pending";
  const [appeals, counts] = await Promise.all([getScanAppeals(db, filter), getScanAppealCounts(db)]);
  return { filter, appeals, counts };
}

const ADMIN_USERS_PER_PAGE = 50;

/** ?tab=1 は削除済みのユーザー */
export async function usersPage({ admin: { db }, query }: AdminPageContext) {
  const tabIndex = query.get("tab") === "1" ? 1 : 0;
  const { page, limit, offset } = pageWindow(query, ADMIN_USERS_PER_PAGE);

  const [pageUsers, active, deleted] = await Promise.all([
    db.select({
      id: users.id, username: userProfiles.username, displayName: userProfiles.displayName, avatarUrl: userProfiles.avatarUrl,
      email: users.email, role: users.role, createdAt: users.createdAt, deletedAt: users.deletedAt, deactivatedAt: users.deactivatedAt,
      suspendedAt: users.suspendedAt, twoFactorEnabled: users.twoFactorEnabled, premiumTier: users.premiumTier, premiumUntil: users.premiumUntil,
      trustScore: userTrust.score, trustTier: userTrust.tier,
    }).from(users)
      .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
      .leftJoin(userTrust, eq(users.id, userTrust.userId))
      .where(tabIndex === 0 ? isNull(users.deletedAt) : isNotNull(users.deletedAt))
      .orderBy(desc(users.createdAt)).limit(limit).offset(offset).all(),
    db.select({ count: sql<number>`count(*)` }).from(users).where(isNull(users.deletedAt)).get(),
    db.select({ count: sql<number>`count(*)` }).from(users).where(isNotNull(users.deletedAt)).get(),
  ]);

  const ids = pageUsers.map((u) => u.id);
  const linked = ids.length
    ? await db.select({ userId: accounts.userId }).from(accounts).where(and(inArray(accounts.userId, ids), eq(accounts.provider, "github"))).all()
    : [];
  const githubLinked = new Set(linked.map((a) => a.userId));

  const activeCount = active?.count ?? 0;
  const deletedCount = deleted?.count ?? 0;
  return {
    users: pageUsers.map((u) => ({ ...u, hasGithub: githubLinked.has(u.id) })),
    tabIndex, activeCount, deletedCount, totalCount: tabIndex === 0 ? activeCount : deletedCount, page, limit,
  };
}
