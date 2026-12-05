import { getDdosState } from "./worker/ddos-state.js";
import { trackRequest } from "./worker/ddos-stats.js";
import { handleDdosCron } from "./worker/ddos-cron.js";
import { handleUsageCron } from "./worker/usage-cron.js";
import { isBotRequest } from "./worker/bot-detect.js";
import { getRuntimeMode, handleRestrictedMode } from "./worker/runtime-mode.js";
import { isCacheableRequest, serveCachedHtml, cacheRenderedHtml } from "./worker/html-serve.js";
import { setCacheGeneration } from "./worker/html-key.js";
import { isProbePath, probeResponse } from "./worker/probe-filter.js";

/**
 * OpenNext の本体は遅延読み込みにする。
 *
 * 静的な import だと Isolate の起動時に Next.js のバンドル全体が評価され、
 * その CPU をキャッシュヒットの要求まで負担することになる。
 */
let openNextWorkerPromise = null;
function loadOpenNextWorker() {
  if (!openNextWorkerPromise) openNextWorkerPromise = import("./.open-next/worker.js").then((m) => m.default);

  return openNextWorkerPromise;
}

// 式は wrangler.toml の [triggers] crons と一致させること
// 時刻指定の Cron（外部同期・バックアップ・信頼ポイント・通知の掃除）は modparks-api が受け持つ
// （workers/api/src/routes/cron.ts）。ここに残るのは Next を読み込まない 10 分ごとの処理だけ

/**
 * 10 分ごとの Cron。DDoS の自動解除と利用量のスライス取り込みを行う。
 *
 * 以前はここで公開ページの事前描画も交互に行っていたが、Cron も 10ms の上限を受けるため
 * 描画が毎回打ち切られていた。描画結果の保存は閲覧者の要求の側へ移した（html-serve.js）。
 */
const TICK_CRON = "*/10 * * * *";

function isDownloadPath(path) {
  return path === "/api/download" || path.startsWith("/api/download/");
}

/** lib/download/countPolicy.ts と対応させること */
const DDOS_STATE_HEADER = "x-mp-ddos-state";
const BOT_HEADER = "x-mp-bot";

/**
 * ダウンロード計数の判定材料をヘッダへ載せ替える。
 *
 * Next.js 側で D1 や cf を引き直さずに済ませるためのもの。
 * クライアントが同名ヘッダを送ってきても、ここで必ず上書きするため詐称できない。
 */
function withCountSignals(req, state, isBot) {
  const headers = new Headers(req.headers);
  headers.set(DDOS_STATE_HEADER, state);
  headers.set(BOT_HEADER, isBot ? "1" : "0");

  return new Request(req, { headers });
}

export default {
  /** OpenNext の fetch ハンドラをラップし、手前でDDoS統計の収集だけを行う */
  async fetch(req, env, ctx) {
    setCacheGeneration(env.CF_VERSION_METADATA?.id);
    const url = new URL(req.url);

    // 運用モードの判定は最初に行う。止めている間は本体の処理を一切走らせない
    const restricted = handleRestrictedMode(
      req,
      url,
      await getRuntimeMode(env),
      env.ARCHIVE_ORIGIN || url.origin
    );
    if (restricted) return restricted;

    // DDoS 状態の D1 読み出しより前に返す。探索アクセスに 1 件分のコストもかけない
    if (isProbePath(url.pathname)) return probeResponse();

    const isDownload = isDownloadPath(url.pathname);
    let forwarded = req;

    // 集計はあくまで付随処理なので、失敗しても Next.js への転送は必ず行う
    try {
      const state = await getDdosState(env.DB);
      const isBot = isBotRequest(req);

      // 防護中は WAF 側が捌くため、集計するのは NORMAL のときだけ
      if (state.currentState === "NORMAL") {
        trackRequest(req, url, env, ctx, isDownload, isBot);
      }
      // ヘッダの付け替えはコストがかかるため、判定を使うダウンロードのみに限る
      if (isDownload) {
        forwarded = withCountSignals(req, state.currentState, isBot);
      }
    } catch (e) {
      console.error("[DDOS-GUARD] Intercept error:", e);
    }

    const cacheable = isCacheableRequest(req, url);
    if (cacheable) {
      const cached = await serveCachedHtml(req, url, env, ctx);
      if (cached) return cached;
    }

    const worker = await loadOpenNextWorker();
    const res = await worker.fetch(forwarded, env, ctx);

    return cacheable ? cacheRenderedHtml(ctx, req, url, res, env.SETTINGS_KV) : res;
  },

  /** Cloudflare Cron Triggers 用のハンドラ */
  async scheduled(controller, env) {
    if (controller.cron !== TICK_CRON) return console.error(`[CRON] Unknown schedule: ${controller.cron}`);

    await handleDdosCron(env);
    await handleUsageCron(env);
  },
};
