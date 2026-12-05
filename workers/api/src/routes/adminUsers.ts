import type { Context, Hono } from "hono";
import * as users from "@modparks/core/admin/users";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody } from "../adminRoute";

/** 管理画面のユーザー操作（/api/app/admin/users/*）。以前は Server Action（lib/actions/admin/users.ts）だった */
const BASE = "/api/app/admin/users";

/** ルートの :id。登録したパスにしか来ないので必ずある */
const id = (c: Context) => c.req.param("id") as string;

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
  app.delete(`${BASE}/:id/hard`, adminRoute((c, admin) => users.hardDeleteUser(admin, id(c))));
  app.delete(`${BASE}/:id`, adminRoute((c, admin) => users.deleteUser(admin, chreeIdConfigFrom(c.env), id(c))));

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["purge-deleted", ":id/role", ":id/suspension", ":id/premium", ":id/username", ":id/hard", ":id"]) app.all(`${BASE}/${path}`, methodNotAllowed);
}
