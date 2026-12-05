import type { Database } from "../db/client";

/**
 * 公開 API のハンドラが受け取る資源。
 *
 * Next のルートハンドラと Hono(workers/api) の両方から呼ぶため、
 * バインディングは呼び出し側が取り出して渡す。
 */
export type ApiContext = { db: Database; kv: KVNamespace };
