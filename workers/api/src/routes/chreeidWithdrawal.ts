import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import { answerWithdrawal, verifyWithdrawalToken } from "@modparks/core/chreeid/withdrawal";
import type { ApiWorkerEnv } from "../env";

type Env = { Bindings: ApiWorkerEnv };

/**
 * POST /api/chreeid/withdrawal — ChreeID のクライアント設定「削除依頼の URL」。
 * 利用者が ChreeID を退会するとき、withdrawal_token がフォーム形式で届く。
 */
async function postWithdrawal(c: Context<Env>) {
  const config = chreeIdConfigFrom(c.env);
  if (!config) return c.json({ error: "not_found" }, 404);

  const form = await c.req.parseBody();
  const token = form.withdrawal_token;
  if (typeof token !== "string" || token === "") return c.json({ error: "invalid_request" }, 400);

  try {
    const claims = await verifyWithdrawalToken(config, token);
    if (!claims) return c.json({ error: "invalid_token" }, 401);
    return c.json(await answerWithdrawal(getDb(c.env.DB), claims));
  } catch (e: unknown) {
    // 200 以外を返せば ChreeID が再送する
    console.error("[ChreeID] withdrawal failed:", e);
    return c.json({ error: "server_error" }, 500);
  }
}

export function registerChreeIdWithdrawalApi(app: Hono<Env>) {
  app.post("/api/chreeid/withdrawal", postWithdrawal);
  app.all("/api/chreeid/withdrawal", (c: Context) => c.body(null, 405));
}
