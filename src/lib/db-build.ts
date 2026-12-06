import type { Env } from "@modparks/core/db/client";

/** next build の実行中か。Next がビルドの間だけ NEXT_PHASE をこの値にする */
export const isBuildPhase = () => process.env.NEXT_PHASE === "phase-production-build";

let buildProxyPromise: Promise<{ env: Env }> | null = null;

/**
 * ビルド中に本番の D1 を読むためのバインディング（wrangler.build.toml の remote = true）。
 * 静的書き出しでは公開ページの HTML をビルド時に作るため、本番のデータが要る。
 * 全ページで 1 つの接続を共有する（getPlatformProxy の起動は重い）。
 */
export async function getBuildD1(): Promise<D1Database> {
  if (!buildProxyPromise) {
    buildProxyPromise = import(/* webpackIgnore: true */ "wrangler")
      .then((wrangler) => wrangler.getPlatformProxy<Env>({ configPath: "wrangler.build.toml", persist: false }));
  }
  const { env } = await buildProxyPromise;
  return env.DB;
}
