import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import { approveAuthorization, denyAuthorization } from "@modparks/core/oauth/consent";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/** OAuth 同意画面の操作（/api/app/oauth/consent/*）。以前は Server Action だった */

/** 入口なので、壊れた本文は 500 にせず空のクエリとして扱う（検証で invalid_request になる） */
async function readQuery(c: Ctx): Promise<string> {
  const body = await c.req.json<{ query?: unknown }>().catch(() => ({} as { query?: unknown }));
  return typeof body.query === "string" ? body.query : "";
}

/** 未ログインは Server Action の頃と同じく 200 で unauthenticated を返す。画面がその形で分岐しているため */
async function postApprove(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth.status === 401 ? c.json({ success: false, error: "unauthenticated" }) : auth;

  return c.json(await approveAuthorization(auth.db, auth.userId, await readQuery(c)));
}

async function postDeny(c: Ctx) {
  return c.json(await denyAuthorization(getDb(c.env.DB), await readQuery(c)));
}

export function registerOAuthConsentApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.post("/api/app/oauth/consent/approve", postApprove);
  app.post("/api/app/oauth/consent/deny", postDeny);

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["/api/app/oauth/consent/approve", "/api/app/oauth/consent/deny"]) app.all(path, methodNotAllowed);
}
