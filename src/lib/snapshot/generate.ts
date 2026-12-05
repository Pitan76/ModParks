import type { Database } from "@modparks/core/db/client";
import { generateSnapshot as generate, type SnapshotResult } from "@modparks/core/snapshot/generate";

/**
 * スナップショット生成の Next 側の入口。
 *
 * 本体は core にあり、ここは本体 Worker の env からバケットと静的ファイルを取り出して渡すだけ。
 */

type SnapshotEnv = { modparks_static?: R2Bucket; ASSETS?: Fetcher };

async function resolveEnv(): Promise<SnapshotEnv> {
  if (process.env.NODE_ENV === "development" && process.release?.name === "node") {
    const { getCachedPlatformProxy } = await import("@/lib/proxy");
    return (await getCachedPlatformProxy()).env as unknown as SnapshotEnv;
  }

  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  return (await getCloudflareContext({ async: true })).env as unknown as SnapshotEnv;
}

export async function generateSnapshot(db: Database): Promise<SnapshotResult> {
  const env = await resolveEnv();
  if (!env.modparks_static) throw new Error("modparks_static binding not found");

  const assets = env.ASSETS;

  return generate({
    db,
    bucket: env.modparks_static,
    r2PublicUrl: process.env.R2_PUBLIC_URL,
    fetchAsset: assets ? (path) => assets.fetch(`https://assets.invalid${path}`) : null,
  });
}
