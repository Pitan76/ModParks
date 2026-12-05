import type { Context, Hono } from "hono";
import * as trust from "@modparks/core/admin/trust";
import { backfillTrust } from "@modparks/core/trust/backfill";
import { requireTotp } from "@modparks/core/admin/reauth";
import type { TrustTier } from "@modparks/core/db/schema";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody } from "../adminRoute";

/** 信頼スコアの管理操作（/api/app/admin/trust/*）。以前は Server Action（lib/actions/adminTrust.ts）だった */
const id = (c: Context) => c.req.param("id") as string;
const text = (value: unknown) => (typeof value === "string" ? value : "");
/** 整数かどうかの検証は core 側で行い、文言付きで断る */
const num = (value: unknown) => (typeof value === "number" ? value : NaN);

/** 段階は core 側で既知の値か確かめる。期限は ISO 文字列で受ける */
const postTierOverride = adminRoute(async (c, admin) => {
  const { tier, reason, until } = await readBody(c);
  const untilDate = typeof until === "string" && until ? new Date(until) : null;
  return trust.setTrustTierOverride(admin, id(c), typeof tier === "string" ? (tier as TrustTier) : null, text(reason), untilDate);
});

/**
 * 信頼ポイントの遡及投入。導入時に 1 度だけ実行する。以前は Next の /api/admin/trust/backfill。
 * 既定は dry-run で、段階の分布を返すだけ。本実行は多数のユーザのスコアを一斉に動かすため TOTP を求める。
 */
const postBackfill = adminRoute(async (c, admin) => {
  const { dryRun, totpToken } = await readBody(c);
  const isDryRun = dryRun !== false;
  if (!isDryRun) {
    try {
      await requireTotp(admin.db, c.env.AUTH, admin.adminId, text(totpToken));
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Unauthorized" };
    }
  }
  return { success: true, ...(await backfillTrust(admin.db, { dryRun: isDryRun })) };
});

export function registerAdminTrustApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  const base = "/api/app/admin/trust";
  app.post(`${base}/backfill`, postBackfill);
  app.post(`${base}/adjust`, adminRoute(async (c, admin) => {
    const { userIds, delta, reason } = await readBody(c);
    return trust.adjustTrustScores(admin, Array.isArray(userIds) ? userIds.filter((u): u is string => typeof u === "string") : [], num(delta), text(reason));
  }));
  app.post(`${base}/:id/adjust`, adminRoute(async (c, admin) => {
    const { delta, reason } = await readBody(c);
    return trust.adjustTrustScore(admin, id(c), num(delta), text(reason));
  }));
  app.post(`${base}/:id/tier-override`, postTierOverride);
  app.post(`${base}/:id/frozen`, adminRoute(async (c, admin) => {
    const { frozen, reason } = await readBody(c);
    return trust.setTrustFrozen(admin, id(c), frozen === true, text(reason));
  }));
  app.post(`${base}/:id/events/:eventId/reverse`, adminRoute(async (c, admin) =>
    trust.reverseTrustEventAction(admin, id(c), c.req.param("eventId") as string, text((await readBody(c)).reason))));
  app.post(`${base}/:id/recompute`, adminRoute((c, admin) => trust.recomputeTrustAction(admin, id(c))));

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["backfill", "adjust", ":id/adjust", ":id/tier-override", ":id/frozen", ":id/events/:eventId/reverse", ":id/recompute"]) app.all(`${base}/${path}`, methodNotAllowed);
}
