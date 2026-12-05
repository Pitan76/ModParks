import type { Context, Hono } from "hono";
import { issueMergeCode, MERGE_CODE_TTL_SEC, verifyMergeCode } from "@modparks/core/account/merge/mergeCode";
import { mergeAccounts, previewMerge, type MergeRequest } from "@modparks/core/account/merge/execute";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import { deactivateChreeId } from "@modparks/core/chreeid/lifecycle";
import type { Database } from "@modparks/core/db/client";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { respond } from "../appContext";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * 利用者自身によるアカウント統合（/api/app/account-merge/*）。
 * 統合される側でコードを発行し、統合先でログインしてそのコードを入力する。
 */
const BASE = "/api/app/account-merge";

/** 入口なので、壊れた本文は 500 にせず空として扱う */
const readCode = async (c: Ctx) => {
  const body = await c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));
  return typeof body.code === "string" ? body.code : "";
};

/** ログイン中の本人を統合先とし、コードから統合される側を取り出す。取り出せなければそのまま返せる応答を返す */
async function resolveRequest(c: Ctx): Promise<{ db: Database; req: MergeRequest } | Response> {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const sourceId = await verifyMergeCode(c.env.AUTH_SECRET, await readCode(c));
  if (!sourceId) return respond(c, { error: "invalidCode" });
  return { db: auth.db, req: { sourceId, targetId: auth.userId, performedBy: auth.userId, byAdmin: false, carryRole: false } };
}

/** POST /code — 統合される側でログインしている間にコードを発行する */
async function postCode(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  return respond(c, { code: await issueMergeCode(c.env.AUTH_SECRET, auth.userId), expiresInSec: MERGE_CODE_TTL_SEC });
}

/** POST /preview — 統合先でコードを入力し、引き継ぐ件数を確かめる */
async function postPreview(c: Ctx) {
  const resolved = await resolveRequest(c);
  if (resolved instanceof Response) return resolved;
  return respond(c, await previewMerge(resolved.db, resolved.req));
}

/** POST / — 統合を実行する */
async function postMerge(c: Ctx) {
  const resolved = await resolveRequest(c);
  if (resolved instanceof Response) return resolved;

  const result = await mergeAccounts(resolved.db, resolved.req);
  if ("success" in result) await deactivateChreeId(chreeIdConfigFrom(c.env), resolved.req.sourceId);
  return respond(c, result);
}

export function registerAccountMergeApi(app: Hono<Env>) {
  app.post(`${BASE}/code`, postCode);
  app.post(`${BASE}/preview`, postPreview);
  app.post(BASE, postMerge);

  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of [`${BASE}/code`, `${BASE}/preview`, BASE]) app.all(path, methodNotAllowed);
}
