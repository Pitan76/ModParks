import { desc, eq, sql } from "drizzle-orm";
import { posts, oauthClients, settingsAudit, backupAudit, ddosAudit } from "@modparks/core/db/schema";
import { recordDeletion } from "@modparks/core/backup/tombstone";
import type { Database } from "@modparks/core/db/client";
import type { AdminContext } from "@modparks/core/admin/context";

/** 管理画面のコンテンツ削除・OAuth クライアントの切り替え・監査ログの閲覧。戻り値は移設前の Server Action と同じ */

/** projects / ideas は posts の削除に連動して消える。逆に子だけを消すと、公開中の posts が残ってページとサイトマップに出続ける */
async function deletePost(db: Database, postId: string) {
  await db.delete(posts).where(eq(posts.id, postId));
  await recordDeletion(db, "posts", postId);
}

export async function adminDeleteProject({ db }: AdminContext, projectId: string) {
  await deletePost(db, projectId);
  return { success: true };
}

export async function adminDeleteIdea({ db }: AdminContext, ideaId: string) {
  await deletePost(db, ideaId);
  return { success: true };
}

/** 公式連携（isTrusted）を切り替える */
export async function setOAuthClientTrusted({ db }: AdminContext, clientId: string, isTrusted: boolean) {
  await db.update(oauthClients).set({ isTrusted }).where(eq(oauthClients.id, clientId));
  return { success: true };
}

/** 無効化状態（disabledAt）を切り替える */
export async function setOAuthClientDisabled({ db }: AdminContext, clientId: string, isDisabled: boolean) {
  await db.update(oauthClients).set({ disabledAt: isDisabled ? new Date() : null }).where(eq(oauthClients.id, clientId));
  return { success: true };
}

export const AUDIT_TABLES = { settings: settingsAudit, backup: backupAudit, ddos: ddosAudit } as const;
export type AuditKind = keyof typeof AUDIT_TABLES;

export interface AuditPage<TLog> {
  logs: TLog[];
  total: number;
}

/** 監査ログを新しい順に1ページ分と総件数を返す。対象テーブルが違うだけで手順は同一 */
export async function fetchAuditPage<K extends AuditKind>({ db }: AdminContext, kind: K, limit: number, offset: number): Promise<AuditPage<(typeof AUDIT_TABLES)[K]["$inferSelect"]>> {
  const table = AUDIT_TABLES[kind];
  const logs = await db.select().from(table).orderBy(desc(table.createdAt)).limit(limit).offset(offset).all();
  const countRes = await db.select({ count: sql<number>`count(*)` }).from(table).get();

  return { logs: logs as (typeof AUDIT_TABLES)[K]["$inferSelect"][], total: countRes?.count ?? 0 };
}
