import type { Context, Hono } from "hono";
import { toggleManualUnderAttack } from "@modparks/core/admin/ddos";
import { toggleDdosProtection } from "../../../../worker/ddos-waf.js";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody } from "../adminRoute";

/** 手動で受け付ける防護時間の上限（分）。誤入力で何日も WAF が掛かりっぱなしにならないように */
const MAX_DURATION_MINUTES = 24 * 60;

/** POST /api/app/admin/ddos/under-attack — 本文は { enable, durationMinutes }。以前は Server Action だった */
const postUnderAttack = adminRoute(async (c, admin) => {
  const { enable, durationMinutes } = await readBody(c);
  const minutes = typeof durationMinutes === "number" && durationMinutes > 0 ? Math.min(durationMinutes, MAX_DURATION_MINUTES) : 10;
  return toggleManualUnderAttack(admin, (on, slug) => toggleDdosProtection(c.env, on, slug), enable === true, minutes);
});

export function registerAdminDdosApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.post("/api/app/admin/ddos/under-attack", postUnderAttack);
  app.all("/api/app/admin/ddos/under-attack", (c: Context) => c.body(null, 405));
}
