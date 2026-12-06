import type { Context } from "hono";
import { getDb } from "@modparks/core/db/client";
import { runCleanup, runHourlySync, runTrustSync, type CronContext } from "@modparks/core/cron/jobs";
import { runDailyBackup } from "@modparks/core/cron/backup";
import { describeError } from "@modparks/core/errors/describe";
import { rollupSliceIncrements } from "@modparks/core/usage/sliceRollup";
import { expireModeIfDue } from "@modparks/core/runtime/mode";
import { checkRebuild } from "@modparks/core/rebuild/trigger";
import type { ApiWorkerEnv } from "../env";

/**
 * 定期実行の入口。
 *
 * 以前は本体 Worker が Cron から自分自身の Next ルートを叩いていたが、
 * OpenNext の読み込みだけで CPU 上限（Free は 10ms）に達し、毎時の同期の
 * 大半が打ち切られていた（memo/REPORT-1205.md）。Next を通さないこちらで受ける。
 */

type CronJob = (env: ApiWorkerEnv) => Promise<unknown>;

function toCronContext(env: ApiWorkerEnv): CronContext {
  return {
    db: getDb(env.DB),
    kv: env.SETTINGS_KV,
    analytics: { CLOUDFLARE_ACCOUNT_ID: env.CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_ANALYTICS_TOKEN: env.CLOUDFLARE_ANALYTICS_TOKEN },
    webhookUrl: env.DISCORD_WEBHOOK_URL,
    curseforgeApiKey: env.CURSEFORGE_FOR_STUDIOS_API_KEY,
  };
}

/**
 * バックアップ。スナップショットのシェルは本体の Static Assets にあるため、公開 URL から取る。
 * Static Assets は Worker を起動せずに返るので、本体の CPU 枠は使わない。
 */
function backup(env: ApiWorkerEnv) {
  const db = getDb(env.DB);
  const origin = new URL(env.NEXT_PUBLIC_APP_URL).origin;

  return runDailyBackup(
    { db, kv: env.SETTINGS_KV, bucket: env.modparks_storage, encryptionKey: env.BACKUP_ENCRYPTION_KEY, drive: env },
    { bucket: env.modparks_static, r2PublicUrl: env.R2_PUBLIC_URL, fetchAsset: (path) => fetch(`${origin}${path}`) },
  );
}

/**
 * 内容更新のビルドの起動。トークンは設定リポジトリと同じもの（同じリポジトリに contents:write が要る）。
 * 未設定なら起動できないので、黙って飛ばさず失敗として記録に残す。
 */
function rebuild(env: ApiWorkerEnv, includeEdits: boolean) {
  if (!env.GITHUB_CONFIG_REPO || !env.GITHUB_CONFIG_TOKEN) throw new Error("GITHUB_CONFIG_REPO / GITHUB_CONFIG_TOKEN not configured");
  return checkRebuild({ db: getDb(env.DB), kv: env.SETTINGS_KV, repo: env.GITHUB_CONFIG_REPO, token: env.GITHUB_CONFIG_TOKEN }, includeEdits);
}

/** パス名と処理の対応。手動実行の URL もこれで決まる */
export const CRON_JOBS: Record<string, CronJob> = {
  "sync-external": (env) => runHourlySync(toCronContext(env)),
  trust: (env) => runTrustSync(toCronContext(env)),
  cleanup: (env) => runCleanup(toCronContext(env)),
  backup,
  rebuild: (env) => rebuild(env, true),
  // 定期実行は本体の worker/usage-cron.js が担う。ここは手動実行の入口だけ。
  // 戻し忘れで止まったままにならないよう、運用モードの期限切れもここで後始末する
  usage: async (env) => ({
    requests: await rollupSliceIncrements(getDb(env.DB)),
    modeRestored: await expireModeIfDue(env.SETTINGS_KV),
  }),
};

/** 式は wrangler.toml の [triggers] crons と一致させること */
const CRON_EXPRESSION = "*/10 * * * *";

/**
 * 本文の更新を確かめる分。毎時の処理（0 分）と同じ起動に重ねると CPU の上限に近づくため、ずらす。
 * パスの増減（公開・削除・非公開化）は 10 分ごとの全起動で確かめる。
 */
const EDITS_CHECK_MINUTE = 10;

/**
 * 日次の処理を割り当てる時刻（UTC）。割り当ての無い時刻は外部同期を行う。
 *
 * Cron Triggers はアカウント全体で 5 本までで、同じアカウントの他の Worker とも
 * 枠を分け合う。毎時 1 本だけを登録し、時刻で処理を振り分けることで枠を使わずに済ませる。
 * 1 回の起動で 1 つの処理だけを動かすため、CPU の上限も処理ごとに使える。
 * 外部同期は 3 日以上古いものが対象なので、1 日 3 回休んでも取りこぼさない。
 */
const DAILY_SLOTS: Record<number, string> = {
  3: "backup",
  4: "trust",
  5: "cleanup",
};

/** 起動時刻から実行する処理を決める */
function jobForHour(scheduledTime: number): string {
  return DAILY_SLOTS[new Date(scheduledTime).getUTCHours()] ?? "sync-external";
}

/** Cron の 1 本が落ちても次回の実行は続くので、ここで記録して終える */
async function runJob(name: string, env: ApiWorkerEnv) {
  try {
    const result = await CRON_JOBS[name](env);
    console.log(`[CRON] ${name} done:`, JSON.stringify(result));

    return { ok: true as const, result };
  } catch (error) {
    const reason = describeError(error);
    console.error(`[CRON] ${name} failed:`, reason);

    return { ok: false as const, error: reason };
  }
}

/** Cron Triggers のハンドラ。10 分ごとに起動し、毎時の処理は 0 分のときだけ行う */
export async function scheduled(controller: ScheduledController, env: ApiWorkerEnv) {
  if (controller.cron !== CRON_EXPRESSION) return console.error(`[CRON] Unknown schedule: ${controller.cron}`);

  const minute = new Date(controller.scheduledTime).getUTCMinutes();
  if (minute === 0) return void await runJob(jobForHour(controller.scheduledTime), env);
  await runRebuildCheck(env, minute === EDITS_CHECK_MINUTE);
}

async function runRebuildCheck(env: ApiWorkerEnv, includeEdits: boolean) {
  try {
    console.log("[CRON] rebuild:", JSON.stringify(await rebuild(env, includeEdits)));
  } catch (error) {
    console.error("[CRON] rebuild failed:", describeError(error));
  }
}

/**
 * 手動実行の入口。`Authorization: Bearer ${CRON_SECRET}` が必要。
 *
 * シークレットが未設定なら実行しない。未設定を理由に誰でも叩ける状態にすると、
 * 外部 API の同期を外から誘発できてしまうため。
 */
export async function getCron(c: Context<{ Bindings: ApiWorkerEnv }>) {
  const secret = c.env.CRON_SECRET;
  if (!secret) return c.text("Cron secret not configured", 503);
  if (c.req.header("authorization") !== `Bearer ${secret}`) return c.text("Unauthorized", 401);

  const name = c.req.param("job") ?? "";
  if (!CRON_JOBS[name]) return c.json({ error: "Not Found" }, 404);

  const outcome = await runJob(name, c.env);
  if (!outcome.ok) return c.json({ success: false, error: outcome.error }, 500);

  return c.json({ success: true, ...(outcome.result as object) });
}
