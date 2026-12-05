import { sql, type SQL } from "drizzle-orm";
import { userProfiles, userSettings } from "@modparks/core/db/schema";
import { CHREEID_PROVIDER } from "@modparks/core/chreeid/provision";
import { fillableColumns, listMovedTables, type UserRefTable } from "./userRefs";

/**
 * アカウント統合の SQL。呼び出し側はこれを1つの D1 batch に積み、全体を1トランザクションで実行する。
 *
 * 表ごとに UPDATE を1文にまとめ、参照列が複数ある表も1回の走査で済ませる。
 * 付け替えられずに残った行（付け替え先に同じ行があったもの）と引き継がない表の行は、
 * 最後に統合される側の users を消したときの cascade で消える。
 */

export type MergeIds = { sourceId: string; targetId: string };

/** 統合後の users 行に反映する値。統合される側の行を消した後でないと一意制約に触れるため、事前に読んで渡す */
export type TargetUserPatch = {
  role?: "admin";
  premium?: { tier: "premium"; until: Date | null };
  login?: { email: string; emailVerified: Date | null; passwordHash: string | null };
  githubId?: string;
};

const id = (name: string) => sql.identifier(name);

/** 参照列ごとに「統合される側なら統合先へ」と置き換える。1表に参照列が複数あっても1文で済ませる */
export function moveStatement(ref: UserRefTable, { sourceId, targetId }: MergeIds): SQL {
  const sets = ref.columns.map((c) => sql`${id(c)} = CASE WHEN ${id(c)} = ${sourceId} THEN ${targetId} ELSE ${id(c)} END`);
  const where = ref.columns.map((c) => sql`${id(c)} = ${sourceId}`);
  const verb = ref.unique ? sql`UPDATE OR IGNORE` : sql`UPDATE`;
  return sql`${verb} ${id(ref.table)} SET ${sql.join(sets, sql`, `)} WHERE ${sql.join(where, sql` OR `)}`;
}

/** 1ユーザー1行の表で、統合先が空の列だけ統合される側の値で埋める */
function fillStatement(table: typeof userProfiles | typeof userSettings, tableName: string, ids: MergeIds): SQL | null {
  const columns = fillableColumns(table);
  if (columns.length === 0) return null;
  const sets = columns.map((c) => sql`${id(c)} = COALESCE(${id(c)}, (SELECT s.${id(c)} FROM ${id(tableName)} s WHERE s.user_id = ${ids.sourceId}))`);
  return sql`UPDATE ${id(tableName)} SET ${sql.join(sets, sql`, `)} WHERE user_id = ${ids.targetId}`;
}

/** 両者が同じキーで行を持つ表の数値を合算する。付け替えでは片方が IGNORE で捨てられるため先に足し込む */
function sumStatement(table: string, key: string, valueColumn: string, { sourceId, targetId }: MergeIds): SQL {
  const t = id(table), k = id(key), v = id(valueColumn);
  return sql`UPDATE ${t} SET ${v} = ${v} + (SELECT s.${v} FROM ${t} s WHERE s.${k} = ${t}.${k} AND s.user_id = ${sourceId})
    WHERE user_id = ${targetId} AND ${k} IN (SELECT ${k} FROM ${t} WHERE user_id = ${sourceId})`;
}

/** 付け替えより前に実行する、合算と補完 */
function preStatements(ids: MergeIds, keepChreeIdLink: boolean): SQL[] {
  const { sourceId, targetId } = ids;
  const fills = [fillStatement(userProfiles, "user_profiles", ids), fillStatement(userSettings, "user_settings", ids)];
  return [
    // 引き継がない ChreeID の紐付けは、付け替えより前に外す。統合される側の ChreeID は統合後に停止するため、
    // 引き継ぐと使えない入口が残る。統合先は次のログインで自分の ChreeID が用意される（ensureChreeId）
    ...(keepChreeIdLink ? [] : [sql`DELETE FROM account WHERE userId = ${sourceId} AND provider = ${CHREEID_PROVIDER}`]),
    ...fills.filter((s): s is SQL => s !== null),
    sumStatement("reward_allocations", "period_id", "points", ids),
    sumStatement("project_reward_shares", "project_id", "share_bps", ids),
    // 残高は台帳から再構築できるキャッシュ。台帳は付け替えるので、キャッシュも同じ値になるよう合算する
    sql`UPDATE point_accounts SET
      balance = balance + COALESCE((SELECT s.balance FROM point_accounts s WHERE s.user_id = ${sourceId}), 0),
      lifetime_earned = lifetime_earned + COALESCE((SELECT s.lifetime_earned FROM point_accounts s WHERE s.user_id = ${sourceId}), 0),
      lifetime_spent = lifetime_spent + COALESCE((SELECT s.lifetime_spent FROM point_accounts s WHERE s.user_id = ${sourceId}), 0)
      WHERE user_id = ${targetId}`,
    // 信頼スコアは高い方を採る。低い方に揃えると、統合しただけで投稿制限がかかりうる
    sql`UPDATE user_trust SET (score, tier) = (SELECT s.score, s.tier FROM user_trust s WHERE s.user_id = ${sourceId})
      WHERE user_id = ${targetId} AND score < (SELECT s.score FROM user_trust s WHERE s.user_id = ${sourceId})`,
  ];
}

/** 付け替えで生じた、自分自身への参照を消す */
function postStatements({ targetId }: MergeIds): SQL[] {
  return [
    sql`DELETE FROM user_follows WHERE follower_id = ${targetId} AND following_id = ${targetId}`,
    sql`DELETE FROM developer_subscriptions WHERE subscriber_id = ${targetId} AND developer_id = ${targetId}`,
    // 統合される側の作品に統合先が共同編集者として入っていた場合、作者と共同編集者を兼ねてしまう
    sql`DELETE FROM project_members WHERE user_id = ${targetId}
      AND project_id IN (SELECT id FROM posts WHERE author_id = ${targetId})`,
  ];
}

function patchStatement(targetId: string, patch: TargetUserPatch): SQL | null {
  const sets: SQL[] = [];
  if (patch.role) sets.push(sql`role = ${patch.role}`);
  if (patch.premium) sets.push(sql`premium_tier = ${patch.premium.tier}, premium_until = ${patch.premium.until ? Math.floor(patch.premium.until.getTime() / 1000) : null}`);
  if (patch.login) {
    const { email, emailVerified, passwordHash } = patch.login;
    sets.push(sql`email = ${email}, emailVerified = ${emailVerified ? emailVerified.getTime() : null}, password_hash = COALESCE(password_hash, ${passwordHash})`);
  }
  if (patch.githubId) sets.push(sql`github_id = ${patch.githubId}`);
  if (sets.length === 0) return null;
  return sql`UPDATE users SET ${sql.join(sets, sql`, `)} WHERE id = ${targetId}`;
}

/**
 * 統合の全文。順序に意味がある（合算 → 付け替え → 後始末 → 統合される側の削除 → 統合先の更新）
 * @param keepChreeIdLink 統合される側の ChreeID の紐付けを統合先へ引き継ぐか（chreeId.ts の planChreeId が決める）
 */
export function buildMergeStatements(ids: MergeIds, patch: TargetUserPatch, keepChreeIdLink = false): SQL[] {
  const patchSql = patchStatement(ids.targetId, patch);
  return [
    ...preStatements(ids, keepChreeIdLink),
    ...listMovedTables().map((ref) => moveStatement(ref, ids)),
    ...postStatements(ids),
    sql`DELETE FROM users WHERE id = ${ids.sourceId}`,
    ...(patchSql ? [patchSql] : []),
  ];
}

/** 表ごとに統合される側の行数を数える1文。プレビューと監査ログの内訳に使う */
export function buildCountStatement(sourceId: string): SQL {
  const parts = listMovedTables().map((ref) => {
    const where = ref.columns.map((c) => sql`${id(c)} = ${sourceId}`);
    return sql`SELECT ${ref.table} AS t, COUNT(*) AS n FROM ${id(ref.table)} WHERE ${sql.join(where, sql` OR `)}`;
  });
  return sql.join(parts, sql` UNION ALL `);
}
