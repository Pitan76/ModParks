import type { Context, Hono } from "hono";
import * as users from "@modparks/core/admin/users";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import { deactivateChreeId } from "@modparks/core/chreeid/lifecycle";
import { mergeAccounts, previewMerge, type MergeRequest } from "@modparks/core/account/merge/execute";
import type { AdminContext } from "@modparks/core/admin/context";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody } from "../adminRoute";

/** 管理画面のユーザー操作（/api/app/admin/users/*）。以前は Server Action（lib/actions/admin/users.ts）だった */
const BASE = "/api/app/admin/users";

/** ルートの :id。登録したパスにしか来ないので必ずある */
const id = (c: Context) => c.req.param("id") as string;

/** :id を統合される側、into（ユーザー ID またはユーザー名）を統合先とする管理者の統合要求 */
const mergeRequest = async (c: Context, admin: AdminContext, into: unknown, carryRole: unknown): Promise<MergeRequest> => ({
  sourceId: id(c),
  targetId: await users.resolveUserRef(admin.db, typeof into === "string" ? into : ""),
  performedBy: admin.adminId,
  byAdmin: true,
  carryRole: carryRole === true,
});

export function registerAdminUsersApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  // 固定パスを :id より先に登録する
  app.post(`${BASE}/purge-deleted`, adminRoute((_c, admin) => users.purgeDeletedUsers(admin)));
  app.patch(`${BASE}/:id/role`, adminRoute(async (c, admin) => {
    const { role } = await readBody(c);
    return users.updateUserRole(admin, id(c), role === "admin" ? "admin" : "user");
  }));
  app.post(`${BASE}/:id/suspension`, adminRoute((c, admin) => users.toggleUserSuspension(admin, id(c))));
  app.post(`${BASE}/:id/premium`, adminRoute(async (c, admin) => {
    const { days } = await readBody(c);
    return users.grantPremium(admin, id(c), typeof days === "number" ? days : null);
  }));
  app.delete(`${BASE}/:id/premium`, adminRoute((c, admin) => users.revokePremium(admin, id(c))));
  app.patch(`${BASE}/:id/username`, adminRoute(async (c, admin) => {
    const { username } = await readBody(c);
    return users.updateUsernameByAdmin(admin, id(c), typeof username === "string" ? username : "");
  }));
  app.get(`${BASE}/:id/merge`, adminRoute(async (c, admin) => previewMerge(admin.db, await mergeRequest(c, admin, c.req.query("into"), false))));
  app.post(`${BASE}/:id/merge`, adminRoute(async (c, admin) => {
    const { into, carryRole } = await readBody(c);
    const req = await mergeRequest(c, admin, into, carryRole);
    const result = await mergeAccounts(admin.db, req);
    if ("success" in result) await deactivateChreeId(chreeIdConfigFrom(c.env), req.sourceId);
    return result;
  }));
  app.delete(`${BASE}/:id/hard`, adminRoute((c, admin) => users.hardDeleteUser(admin, id(c))));
  app.delete(`${BASE}/:id`, adminRoute((c, admin) => users.deleteUser(admin, chreeIdConfigFrom(c.env), id(c))));

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["purge-deleted", ":id/role", ":id/suspension", ":id/premium", ":id/username", ":id/merge", ":id/hard", ":id"]) app.all(`${BASE}/${path}`, methodNotAllowed);
}
