import type { Context } from "hono";
import { isAdminUser } from "@modparks/core/auth/roles";
import { AdminActionError } from "@modparks/core/admin/errors";
import type { AdminContext } from "@modparks/core/admin/context";
import type { ApiWorkerEnv } from "./env";
import { requireSession } from "./requireSession";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * /api/app/admin/* の共通の入口。管理者かどうかはセッションのロールではなく DB で確かめる
 * （降格直後の古いセッションで操作させないため）。
 *
 * AdminActionError は 422 と文言で返す。画面は Server Action の頃と同じく、その文言を表示する。
 */
/** 管理者でなければそのまま返せる応答を、管理者なら実行者を返す */
export async function requireAdmin(c: Ctx): Promise<AdminContext | Response> {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  if (!(await isAdminUser(auth.db, auth.userId))) return c.json({ error: "Forbidden" }, 403);
  return { db: auth.db, adminId: auth.userId };
}

export function adminRoute(handler: (c: Ctx, admin: AdminContext) => Promise<unknown>) {
  return async (c: Ctx) => {
    const admin = await requireAdmin(c);
    if (admin instanceof Response) return admin;

    try {
      return c.json(await handler(c, admin) as object);
    } catch (e) {
      if (e instanceof AdminActionError) return c.json({ error: e.message }, 422);
      throw e;
    }
  };
}

/** 入口なので、壊れた本文は 500 にせず空として扱う */
export const readBody = (c: Ctx) => c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));
