import type { Context } from "hono";
import { getDb } from "@modparks/core/db/client";
import { handleDownload } from "@modparks/core/download/handler";
import { BOT_HEADER, DDOS_STATE_HEADER } from "@modparks/core/download/countPolicy";
import { getDdosState } from "../../../../worker/ddos-state.js";
import { trackRequest } from "../../../../worker/ddos-stats.js";
import { isBotRequest } from "../../../../worker/bot-detect.js";
import { getRuntimeMode, handleRestrictedMode } from "../../../../worker/runtime-mode.js";
import type { ApiWorkerEnv } from "../env";
import { readSession } from "../session";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * GET /api/download。
 *
 * このパスは本体 Worker を経由しないため、本体の worker-wrapper.js が手前で行っている
 * 処理をここで同じように行う。どれも同じモジュールを読み込んでいるので、判定は本体と一致する。
 * - 運用モード（Static / Maintenance）での停止
 * - DDoS 検知用の集計（最もアクセスの多い経路なので、外すと攻撃を検知できない）
 * - 計上判定に使う DDoS 状態と Bot 判定のヘッダ付与
 */

/**
 * 計上判定の材料をヘッダへ載せる。
 *
 * クライアントが同名ヘッダを送ってきても必ず上書きする。
 * 偽装できるとダウンロード数を操作でき、還元の配分まで歪むため。
 */
export function withCountSignals(req: Request, state: string, isBot: boolean): Request {
  const headers = new Headers(req.headers);
  headers.set(DDOS_STATE_HEADER, state);
  headers.set(BOT_HEADER, isBot ? "1" : "0");

  return new Request(req, { headers });
}

/**
 * DDoS 状態を読み、平常時なら集計に加える。
 *
 * 集計は付随処理なので、失敗しても配布は続ける。状態が読めなければ平常として扱う
 * （getDdosState と同じ方針）。
 */
async function observe(c: Ctx, url: URL, isBot: boolean): Promise<string> {
  try {
    const state = await getDdosState(c.env.DB);
    if (state.currentState === "NORMAL") trackRequest(c.req.raw, url, c.env, c.executionCtx, true, isBot);

    return state.currentState;
  } catch (e) {
    console.error("[DDOS-GUARD] Intercept error:", e);

    return "NORMAL";
  }
}

export async function getDownload(c: Ctx): Promise<Response> {
  const url = new URL(c.req.url);
  const restricted = handleRestrictedMode(c.req.raw, url, await getRuntimeMode(c.env), url.origin);
  if (restricted) return restricted;

  const isBot = isBotRequest(c.req.raw);
  const forwarded = withCountSignals(c.req.raw, await observe(c, url, isBot), isBot);
  const db = getDb(c.env.DB);
  const secret = c.env.AUTH_SECRET;

  return handleDownload({
    db,
    kv: c.env.SETTINGS_KV,
    r2PublicUrl: c.env.R2_PUBLIC_URL,
    readSessionUserId: async () => (secret ? (await readSession(db, forwarded, secret))?.userId ?? null : null),
  }, forwarded);
}
