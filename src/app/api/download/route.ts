import type { NextRequest } from "next/server";
import { handleDownload } from "@modparks/core/download/handler";
import { getDatabase } from "@/lib/db";
import { getSettingsKV } from "@/lib/kv";
import { auth } from "@/lib/auth";

/**
 * GET /api/download の Next 側の入口。本体は core/download/handler.ts。
 *
 * 本番では modparks-api が受け持つため、ここに届くのはローカル開発と、
 * modparks-api のルートを外して切り戻したときだけ。
 * 計上判定のヘッダは worker-wrapper.js が上書きしてから渡している。
 */
export async function GET(req: NextRequest) {
  return handleDownload({
    db: await getDatabase(),
    kv: await getSettingsKV(),
    r2PublicUrl: process.env.R2_PUBLIC_URL,
    readSessionUserId: async () => (await auth())?.user?.id ?? null,
  }, req);
}
