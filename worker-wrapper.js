import { getDdosState } from "./worker/ddos-state.js";
import { trackRequest } from "./worker/ddos-stats.js";
import { handleDdosCron } from "./worker/ddos-cron.js";
import { handleUsageCron } from "./worker/usage-cron.js";
import { isBotRequest } from "./worker/bot-detect.js";
import { getRuntimeMode, handleRestrictedMode } from "./worker/runtime-mode.js";
import { isProbePath, probeResponse } from "./worker/probe-filter.js";
import { serveStatic } from "./worker/static-serve.js";

// 式は wrangler.toml の [triggers] crons と一致させること
// 時刻指定の Cron（外部同期・バックアップ・信頼ポイント・通知の掃除）は modparks-api が受け持つ
// （workers/api/src/routes/cron.ts）。ここに残るのは Next を読み込まない 10 分ごとの処理だけ

/**
 * 10 分ごとの Cron。DDoS の自動解除と利用量のスライス取り込みを行う。
 *
 * 以前はここで公開ページの事前描画も交互に行っていたが、Cron も 10ms の上限を受けるため
 * 描画が毎回打ち切られていた。今は全ページを静的に書き出しているため描画は無い。
 */
const TICK_CRON = "*/10 * * * *";

export default {
  /**
   * 静的に書き出した本体を配る。手前で運用モード・探索アクセス・DDoS 統計を扱う。
   * 動的な処理（API・ダウンロード・認証）は modparks-api が別のルートで受ける
   */
  async fetch(req, env, ctx) {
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

    // 集計はあくまで付随処理なので、失敗しても配信は必ず行う
    try {
      const state = await getDdosState(env.DB);
      // 防護中は WAF 側が捌くため、集計するのは NORMAL のときだけ
      if (state.currentState === "NORMAL") trackRequest(req, url, env, ctx, false, isBotRequest(req));
    } catch (e) {
      console.error("[DDOS-GUARD] Intercept error:", e);
    }

    return serveStatic(req, url, env);
  },

  /** Cloudflare Cron Triggers 用のハンドラ */
  async scheduled(controller, env) {
    if (controller.cron !== TICK_CRON) return console.error(`[CRON] Unknown schedule: ${controller.cron}`);

    await handleDdosCron(env);
    await handleUsageCron(env);
  },
};
