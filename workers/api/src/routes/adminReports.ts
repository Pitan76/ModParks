import type { Context, Hono } from "hono";
import * as reports from "@modparks/core/admin/reports";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody } from "../adminRoute";

/** 通報の処理（/api/app/admin/*）。以前は Server Action（lib/actions/report.ts）だった */
const id = (c: Context) => c.req.param("id") as string;

const patchReport = adminRoute(async (c, admin) => {
  const { status, penalizeReporter } = await readBody(c);
  if (status !== "resolved" && status !== "dismissed") return { success: false };
  return reports.updateReportStatus(admin, id(c), status, penalizeReporter === true);
});

export function registerAdminReportsApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.patch("/api/app/admin/reports/:id", patchReport);
  app.post("/api/app/admin/posts/:id/unpublish", adminRoute((c, admin) => reports.unpublishPost(admin, id(c))));
  app.delete("/api/app/admin/comments/:id", adminRoute((c, admin) => reports.deleteReportedComment(admin, id(c))));
  app.post("/api/app/admin/users/:id/suspend", adminRoute((c, admin) => reports.suspendReportedUser(admin, id(c))));

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["/api/app/admin/reports/:id", "/api/app/admin/posts/:id/unpublish", "/api/app/admin/comments/:id", "/api/app/admin/users/:id/suspend"]) app.all(path, methodNotAllowed);
}
