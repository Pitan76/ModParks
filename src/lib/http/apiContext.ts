import type { ApiContext } from "@modparks/core/api/context";
import { getDatabase } from "@/lib/db";
import { getSettingsKV } from "@/lib/kv";

/** core の API ハンドラへ渡す資源を Next 側の環境から組み立てる */
export async function nextApiContext(): Promise<ApiContext> {
  const [db, kv] = await Promise.all([getDatabase(), getSettingsKV()]);

  return { db, kv };
}
