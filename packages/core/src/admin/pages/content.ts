import { desc, eq, sql } from "drizzle-orm";
import { oauthClients, posts, projects, userProfiles, users } from "@modparks/core/db/schema";
import { listIdeaPosts, countIdeaPosts } from "@modparks/core/queries/postList";
import { fetchAuditPage } from "@modparks/core/admin/content";
import { listBackups } from "@modparks/core/admin/backup";
import { CHREEID_BATCH_SIZE, countChreeIdPending } from "@modparks/core/chreeid/bulkMigration";
import { type AdminPageContext, pageWindow } from "./context";

/** 管理画面のうち、一覧とバックアップ・監査ログ・ChreeID のページの表示データ */

const ADMIN_LIST_PER_PAGE = 50;

/** 管理画面なので下書き・非公開も含めて見る。一覧は平坦な author 列を期待する */
export async function ideasPage({ admin: { db }, query }: AdminPageContext) {
  const { page, limit, offset } = pageWindow(query, ADMIN_LIST_PER_PAGE);
  const [ideaPosts, totalCount] = await Promise.all([
    listIdeaPosts(db, { includeHidden: true, limit, offset }),
    countIdeaPosts(db, { includeHidden: true }),
  ]);
  const ideas = ideaPosts.map((i) => ({
    id: i.id, title: i.title, status: i.status, createdAt: i.createdAt, authorUsername: i.author.username, authorDisplayName: i.author.displayName,
  }));
  return { ideas, totalCount, page, limit };
}

export async function projectsPage({ admin: { db }, query }: AdminPageContext) {
  const { page, limit, offset } = pageWindow(query, ADMIN_LIST_PER_PAGE);
  const [rows, countResult] = await Promise.all([
    db.select({
      id: projects.id, name: posts.title, slug: posts.slug, createdAt: posts.createdAt,
      authorUsername: userProfiles.username, authorDisplayName: userProfiles.displayName,
    }).from(projects)
      .innerJoin(posts, eq(projects.id, posts.id))
      // 作者が削除済みの場合もあるので leftJoin
      .leftJoin(users, eq(posts.authorId, users.id))
      .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
      .orderBy(desc(posts.createdAt)).limit(limit).offset(offset).all(),
    db.select({ count: sql<number>`count(*)` }).from(projects).get(),
  ]);
  return { projects: rows, totalCount: countResult?.count ?? 0, page, limit };
}

export async function oauthPage({ admin: { db } }: AdminPageContext) {
  const rows = await db.select({
    id: oauthClients.id, name: oauthClients.name, description: oauthClients.description, logoUrl: oauthClients.logoUrl,
    homepageUrl: oauthClients.homepageUrl, redirectUris: oauthClients.redirectUris, scopes: oauthClients.scopes,
    isConfidential: oauthClients.isConfidential, isTrusted: oauthClients.isTrusted, disabledAt: oauthClients.disabledAt, createdAt: oauthClients.createdAt,
    owner: { id: users.id, displayName: userProfiles.displayName, username: userProfiles.username, avatarUrl: userProfiles.avatarUrl },
  }).from(oauthClients)
    .innerJoin(users, eq(oauthClients.ownerUserId, users.id))
    .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
    .orderBy(desc(oauthClients.createdAt)).all();
  return { clients: rows };
}

/** 監査ログは種類ごとに最初の 10 件。続きは /api/app/admin/audits/:kind で送る */
export async function logsPage({ admin }: AdminPageContext) {
  const [settings, backups, ddos] = await Promise.all([
    fetchAuditPage(admin, "settings", 10, 0), fetchAuditPage(admin, "backup", 10, 0), fetchAuditPage(admin, "ddos", 10, 0),
  ]);
  return { settings, backups, ddos };
}

export async function backupPage({ storage }: AdminPageContext) {
  return { backups: await listBackups(storage) };
}

export async function chreeIdPage({ admin: { db }, chreeIdEnabled }: AdminPageContext) {
  const counts = chreeIdEnabled ? await countChreeIdPending(db) : { total: 0, pending: 0 };
  return { enabled: chreeIdEnabled, ...counts, batchSize: CHREEID_BATCH_SIZE };
}
