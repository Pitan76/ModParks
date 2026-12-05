import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import type { ChreeIdConfig } from "@modparks/core/chreeid/client";
import { deactivateChreeId, moveChreeIdServiceUser } from "@modparks/core/chreeid/lifecycle";
import { CHREEID_PROVIDER } from "@modparks/core/chreeid/provision";
import { accounts } from "@modparks/core/db/schema";

/**
 * アカウント統合での ChreeID の始末。
 *
 * 統合される側にだけ ChreeID の紐付けがあれば、ChreeID 側のサービスアカウントを統合先へ付け替えて引き継ぐ。
 * 本人が引き取った ChreeID でそのまま統合先へ入れるようにするため。
 * 両方にあるときはどちらを残すか決められないので、統合先の方を残し、統合される側は停止する。
 */

/** 統合の前に決める ChreeID の扱い */
export type ChreeIdPlan = { keepLink: false } | { keepLink: true; sub: string };

/** 統合の前に、統合される側の ChreeID の紐付けを引き継ぐか決める */
export async function planChreeId(db: Database, config: ChreeIdConfig | null, sourceId: string, targetId: string): Promise<ChreeIdPlan> {
  if (!config) return { keepLink: false };

  const rows = await db.select({ userId: accounts.userId, sub: accounts.providerAccountId }).from(accounts)
    .where(and(eq(accounts.provider, CHREEID_PROVIDER), inArray(accounts.userId, [sourceId, targetId]))).all();
  const source = rows.find((r) => r.userId === sourceId);
  if (!source || rows.some((r) => r.userId === targetId)) return { keepLink: false };
  return { keepLink: true, sub: source.sub };
}

/**
 * 統合の後に、ChreeID 側を ModParks に合わせる。
 *
 * 付け替えに失敗したら、引き継いだ紐付けを外して停止する。ChreeID 側が統合される側の ID を指したままだと、
 * パスワードの同期や引き取りが統合先に届かず、統合先に二つ目の ChreeID が用意されてしまうため。
 */
export async function settleChreeId(db: Database, config: ChreeIdConfig | null, plan: ChreeIdPlan, sourceId: string, targetId: string): Promise<void> {
  if (plan.keepLink && await moveChreeIdServiceUser(config, sourceId, targetId) === "moved") return;

  if (plan.keepLink) {
    await db.delete(accounts).where(and(eq(accounts.provider, CHREEID_PROVIDER), eq(accounts.providerAccountId, plan.sub), eq(accounts.userId, targetId)));
  }
  await deactivateChreeId(config, sourceId);
}
