import type { Context, Hono } from "hono";
import { overrideScanStatus, reviewScanAppeal, type ScanAdminContext, type ScanOverrideStatus } from "@modparks/core/admin/scanAppeals";
import type { AdminContext } from "@modparks/core/admin/context";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody } from "../adminRoute";
import { userNotifyContextFor } from "../appContext";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/** 異議申請の裁定とスキャン判定の上書き（/api/app/admin/*）。以前は Server Action（lib/actions/scanAppeal.ts）だった */
const id = (c: Context) => c.req.param("id") as string;
const OVERRIDE_STATUSES: readonly string[] = ["clean", "suspicious", "malicious"];
const optional = (value: unknown) => (typeof value === "string" ? value : undefined);

const scanContext = (c: Ctx, admin: AdminContext): ScanAdminContext => ({
  adminId: admin.adminId,
  notify: userNotifyContextFor(c, admin.db),
  adminWebhookUrl: c.env.DISCORD_WEBHOOK_URL,
});

const postReview = adminRoute(async (c, admin) => {
  const { decision, reviewNote } = await readBody(c);
  if (decision !== "approved" && decision !== "rejected") return { error: "invalidDecision" };
  return reviewScanAppeal(scanContext(c, admin), id(c), decision, optional(reviewNote));
});

const postOverride = adminRoute(async (c, admin) => {
  const { status, note } = await readBody(c);
  if (typeof status !== "string" || !OVERRIDE_STATUSES.includes(status)) return { error: "invalidStatus" };
  return overrideScanStatus(scanContext(c, admin), id(c), status as ScanOverrideStatus, optional(note));
});

export function registerAdminScansApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.post("/api/app/admin/scan-appeals/:id/review", postReview);
  app.post("/api/app/admin/versions/:id/scan-status", postOverride);

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["/api/app/admin/scan-appeals/:id/review", "/api/app/admin/versions/:id/scan-status"]) app.all(path, methodNotAllowed);
}
