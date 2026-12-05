import { eq, inArray } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { deletedRecords, moderationAudit, userProfiles, users } from "@modparks/core/db/schema";
import { buildCountStatement, buildMergeStatements } from "./statements";
import { deriveTargetPatch, type MergeUserRow } from "./targetPatch";
import { planChreeId, settleChreeId } from "./chreeId";
import type { ChreeIdConfig } from "@modparks/core/chreeid/client";

/** 画面側で翻訳するエラーキー */
export type MergeErrorKey = "sameAccount" | "notFound" | "deletedAccount" | "selfAsSource";

export type MergePreview = {
  source: { id: string; username: string | null; email: string | null };
  target: { id: string; username: string | null; email: string | null };
  /** 表ごとの、統合される側の行数。0件の表は含めない */
  counts: Record<string, number>;
};

export type MergeRequest = {
  sourceId: string;
  targetId: string;
  /** 監査ログに残す実行者。利用者自身の統合では統合先の本人 */
  performedBy: string;
  byAdmin: boolean;
  /** 統合される側の管理者権限を引き継ぐか。管理者による統合のときだけ効く（利用者自身の統合で権限が上がるのを防ぐため） */
  carryRole: boolean;
};

type LoadedUser = MergeUserRow & { id: string; username: string | null; deletedAt: Date | null };

/** 3者（統合される側・統合先・実行者）を1クエリで読む */
async function loadUsers(db: Database, ids: string[]): Promise<Map<string, LoadedUser>> {
  const rows = await db.select({
    id: users.id, role: users.role, email: users.email, emailVerified: users.emailVerified,
    passwordHash: users.passwordHash, githubId: users.githubId, premiumTier: users.premiumTier,
    premiumUntil: users.premiumUntil, deletedAt: users.deletedAt, username: userProfiles.username,
  }).from(users).leftJoin(userProfiles, eq(userProfiles.userId, users.id)).where(inArray(users.id, ids)).all();
  return new Map(rows.map((r) => [r.id, r]));
}

function validate(req: MergeRequest, loaded: Map<string, LoadedUser>): MergeErrorKey | null {
  if (req.sourceId === req.targetId) return "sameAccount";
  const source = loaded.get(req.sourceId), target = loaded.get(req.targetId);
  if (!source || !target) return "notFound";
  if (source.deletedAt || target.deletedAt) return "deletedAccount";
  // 管理者が自分自身を統合される側にすると、実行の途中で管理画面ごと締め出される。
  // 利用者自身の統合では、ログイン中のアカウントを畳んで相手側を残す選択がありうる（連携の衝突からの統合）
  if (req.byAdmin && req.sourceId === req.performedBy) return "selfAsSource";
  return null;
}

async function countRows(db: Database, sourceId: string): Promise<Record<string, number>> {
  const rows = await db.all<{ t: string; n: number }>(buildCountStatement(sourceId));
  return Object.fromEntries(rows.filter((r) => r.n > 0).map((r) => [r.t, r.n]));
}

const summary = (u: LoadedUser) => ({ id: u.id, username: u.username, email: u.email });

/** 実行前の確認用。統合される側から引き継ぐ件数を表ごとに返す */
export async function previewMerge(db: Database, req: MergeRequest): Promise<{ error: MergeErrorKey } | MergePreview> {
  const loaded = await loadUsers(db, [req.sourceId, req.targetId, req.performedBy]);
  const error = validate(req, loaded);
  if (error) return { error };

  const source = loaded.get(req.sourceId)!, target = loaded.get(req.targetId)!;
  return { source: summary(source), target: summary(target), counts: await countRows(db, req.sourceId) };
}

/**
 * 統合される側の持ち物を統合先へ付け替え、統合される側を削除する。元に戻す手段は無い。
 *
 * 付け替え・削除・監査ログ・墓標を1つの batch（1トランザクション）で実行するため、
 * 途中で失敗しても一部だけ統合された状態にはならない。
 */
export async function mergeAccounts(db: Database, chreeId: ChreeIdConfig | null, req: MergeRequest): Promise<{ error: MergeErrorKey } | { success: true }> {
  const loaded = await loadUsers(db, [req.sourceId, req.targetId, req.performedBy]);
  const error = validate(req, loaded);
  if (error) return { error };

  const source = loaded.get(req.sourceId)!, target = loaded.get(req.targetId)!;
  const counts = await countRows(db, req.sourceId);
  const chreeIdPlan = await planChreeId(db, chreeId, req.sourceId, req.targetId);
  const statements = buildMergeStatements(req, deriveTargetPatch(source, target, req.byAdmin && req.carryRole), chreeIdPlan.keepLink);

  await db.batch([
    ...statements.map((s) => db.run(s)),
    db.insert(moderationAudit).values({
      action: "user_merge",
      targetId: req.targetId,
      detail: { source: summary(source), counts, byAdmin: req.byAdmin, carryRole: req.byAdmin && req.carryRole },
      performedBy: req.performedBy,
      performedByEmail: loaded.get(req.performedBy)?.email ?? null,
    }),
    // バックアップからのマージ復元で、統合される側が復活しないようにする
    db.insert(deletedRecords).values({ tableName: "users", recordKey: req.sourceId, deletedAt: new Date() })
      .onConflictDoUpdate({ target: [deletedRecords.tableName, deletedRecords.recordKey], set: { deletedAt: new Date() } }),
  ] as unknown as Parameters<Database["batch"]>[0]);

  // ChreeID は外部なので batch に入れられない。統合が確定してから合わせる
  await settleChreeId(db, chreeId, chreeIdPlan, req.sourceId, req.targetId);
  return { success: true };
}
