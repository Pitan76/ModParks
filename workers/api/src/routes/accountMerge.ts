import type { Context, Hono } from "hono";
import { issueMergeCode, MERGE_CODE_TTL_SEC, verifyMergeCode } from "@modparks/core/account/merge/mergeCode";
import { verifyLinkConflictToken } from "@modparks/core/account/merge/linkConflict";
import { mergeAccounts, previewMerge, type MergeRequest } from "@modparks/core/account/merge/execute";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import type { Database } from "@modparks/core/db/client";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { respond } from "../appContext";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * 利用者自身によるアカウント統合（/api/app/account-merge/*）。本人確認の方法が2つある。
 * - 統合コード：統合される側でコードを発行し、統合先でログインしてそのコードを入力する
 * - 連携の衝突（/link）：別の利用者に紐付いた外部アカウントを連携しようとしたときに発行されたトークン
 */
const BASE = "/api/app/account-merge";

type Body = Record<string, unknown>;

/** 入口なので、壊れた本文は 500 にせず空として扱う */
const readBody = (c: Ctx) => c.req.json<Body>().catch(() => ({} as Body));
const str = (value: unknown) => (typeof value === "string" ? value : "");

/** ログイン中の本人と本文から統合要求を組み立てる。本人確認が通らなければ null */
type Resolver = (c: Ctx, userId: string, body: Body) => Promise<MergeRequest | null>;

/** 統合コード。コードを発行した側を畳み、ログイン中の本人へ寄せる */
const fromCode: Resolver = async (c, userId, body) => {
  const sourceId = await verifyMergeCode(c.env.AUTH_SECRET, str(body.code));
  return sourceId ? { sourceId, targetId: userId, performedBy: userId, byAdmin: false, carryRole: false } : null;
};

/**
 * 連携の衝突（linkConflict）。OAuth を通ったことでもう一方の本人だと分かっているので、どちらを残すかを選べる。
 * トークンはその時ログインしていた本人にしか使わせない（URL が漏れても他人には使えないように）
 */
const fromLinkConflict: Resolver = async (c, userId, body) => {
  const conflict = await verifyLinkConflictToken(c.env.AUTH_SECRET, str(body.token));
  if (!conflict || conflict.currentUserId !== userId) return null;

  const keepCurrent = body.keep !== "other";
  const [sourceId, targetId] = keepCurrent ? [conflict.otherUserId, userId] : [userId, conflict.otherUserId];
  return { sourceId, targetId, performedBy: userId, byAdmin: false, carryRole: false };
};

/** 本人確認を通してから実行する。通らなければそのまま返せる応答を返す */
const withRequest = (resolve: Resolver, run: (db: Database, req: MergeRequest, c: Ctx) => Promise<object>) => async (c: Ctx) => {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const req = await resolve(c, auth.userId, await readBody(c));
  if (!req) return respond(c, { error: "invalidCode" });
  return respond(c, await run(auth.db, req, c));
};

/** 引き継ぐ件数を確かめる */
const preview = (db: Database, req: MergeRequest) => previewMerge(db, req);

/** 統合を実行する */
const merge = (db: Database, req: MergeRequest, c: Ctx) => mergeAccounts(db, chreeIdConfigFrom(c.env), req);

/** POST /code — 統合される側でログインしている間にコードを発行する */
async function postCode(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  return respond(c, { code: await issueMergeCode(c.env.AUTH_SECRET, auth.userId), expiresInSec: MERGE_CODE_TTL_SEC });
}

const ROUTES: Record<string, (c: Ctx) => Promise<Response>> = {
  [`${BASE}/code`]: postCode,
  [`${BASE}/preview`]: withRequest(fromCode, preview),
  [BASE]: withRequest(fromCode, merge),
  [`${BASE}/link/preview`]: withRequest(fromLinkConflict, preview),
  [`${BASE}/link`]: withRequest(fromLinkConflict, merge),
};

export function registerAccountMergeApi(app: Hono<Env>) {
  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const [path, handler] of Object.entries(ROUTES)) {
    app.post(path, handler);
    app.all(path, methodNotAllowed);
  }
}
