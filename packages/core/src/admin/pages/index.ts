import { eq } from "drizzle-orm";
import { users } from "@modparks/core/db/schema";
import type { AdminContext } from "@modparks/core/admin/context";
import * as content from "./content";
import * as operations from "./operations";
import * as moderation from "./moderation";
import { configPage } from "./config";

/** ページ名と表示データの対応。/api/app/admin/pages/:page の :page になる */
export const ADMIN_PAGES = {
  ideas: content.ideasPage,
  projects: content.projectsPage,
  oauth: content.oauthPage,
  logs: content.logsPage,
  backup: content.backupPage,
  chreeid: content.chreeIdPage,
  runtime: operations.runtimePage,
  usage: operations.usagePage,
  appeals: operations.appealsPage,
  users: operations.usersPage,
  dashboard: moderation.dashboardPage,
  reports: moderation.reportsPage,
  scans: moderation.scansPage,
  trust: moderation.trustPage,
  trustDetail: moderation.trustDetailPage,
  config: configPage,
};

export type AdminPageName = keyof typeof ADMIN_PAGES;
export type AdminPageData<P extends AdminPageName> = Awaited<ReturnType<(typeof ADMIN_PAGES)[P]>>;
export type { AdminPageContext } from "./context";

export const isAdminPage = (p: string): p is AdminPageName => Object.hasOwn(ADMIN_PAGES, p);

/**
 * 管理画面に入る前の確認。パスワード未設定の管理者は入れない
 * （ソーシャルログインだけの管理者は、連携先が乗っ取られると管理画面まで取られるため）。
 */
export async function adminGate({ db, adminId }: AdminContext): Promise<{ passwordRequired: boolean }> {
  const row = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, adminId)).get();
  return { passwordRequired: !row?.passwordHash };
}
