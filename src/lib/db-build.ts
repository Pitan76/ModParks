import path from "node:path";
import type { Database } from "@modparks/core/db/client";
import { openSqliteDb } from "./db-local";

/** next build の実行中か。Next がビルドの間だけ NEXT_PHASE をこの値にする */
export const isBuildPhase = () => process.env.NEXT_PHASE === "phase-production-build";

/** scripts/snapshot-d1.mjs が書き出す本番 D1 の写し */
export const BUILD_SNAPSHOT_PATH = path.join(process.cwd(), ".build", "d1.sqlite");

let buildDbPromise: Promise<Database> | null = null;

/**
 * ビルド中に読む DB。静的書き出しでは公開ページの HTML をビルド時に作るため、本番のデータが要る。
 * 本番 D1 を remote で直接読むとページ数ぶんの問い合わせで遅く、D1 が internal error を返すため、
 * ビルドの前に 1 回だけ書き出した写しを読む（全ページが同じ時点のデータになる利点もある）。
 */
export function getBuildDatabase(): Promise<Database> {
  if (!buildDbPromise) buildDbPromise = openSqliteDb(BUILD_SNAPSHOT_PATH) as unknown as Promise<Database>;
  return buildDbPromise;
}
