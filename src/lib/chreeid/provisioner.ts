import type { Database } from "@/lib/db";
import * as provision from "@modparks/core/chreeid/provision";
import * as lifecycle from "@modparks/core/chreeid/lifecycle";
import { chreeIdConfig } from "./client";

/**
 * ChreeID のプロビジョニング（Next 側のアダプタ）。本体は core/chreeid/provision.ts・lifecycle.ts。
 * ここは process.env から設定を組み立てて渡すだけ。
 */
export { CHREEID_PROVIDER, findChreeIdSub } from "@modparks/core/chreeid/provision";

export const ensureChreeId = (db: Database, userId: string) => provision.ensureChreeId(chreeIdConfig(), db, userId);

/** @throws Error 設定が無い、または ChreeID に断られた */
export function requestChreeIdClaimUrl(db: Database, userId: string) {
  const config = chreeIdConfig();
  if (!config) throw new Error("ChreeID is not configured");

  return provision.requestChreeIdClaimUrl(config, db, userId);
}

export const isChreeIdMigrated = (userId: string) => provision.isChreeIdMigrated(chreeIdConfig(), userId);

export const syncChreeIdPassword = (userId: string, passwordHash: string) => lifecycle.syncChreeIdPassword(chreeIdConfig(), userId, passwordHash);

export const deactivateChreeId = (userId: string) => lifecycle.deactivateChreeId(chreeIdConfig(), userId);
