import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { checkCronAuth } from "@/lib/cron/auth";
import { rollupSliceIncrements } from "@modparks/core/usage/sliceRollup";
import { expireModeIfDue } from "@modparks/core/runtime/mode";
import { getSettingsKV } from "@/lib/kv";
import { describeError } from "@modparks/core/errors/describe";

export const dynamic = "force-dynamic";

/**
 * スライス集計の取り込み。
 *
 * ddos_slices は 30 分で削除されるため、毎時の実行では取りこぼす。
 * 保持期間より短い 10 分間隔で増分だけを積む。
 *
 * 定期実行は worker/usage-cron.js が担う（Cron の枠で OpenNext を読み込むと
 * バンドル評価だけで CPU 上限に達するため）。ここは手動実行用に残している。
 */
export async function GET(request: Request) {
  const unauthorized = checkCronAuth(request);
  if (unauthorized) return unauthorized;

  try {
    const db = await getDatabase();
  const requests = await rollupSliceIncrements(db);
    // 戻し忘れで止まったままにならないよう、期限切れをここで後始末する
    const modeRestored = await expireModeIfDue(await getSettingsKV());

    return NextResponse.json({ success: true, requests, modeRestored });
  } catch (error) {
    // Cron の応答は誰も読まないので、理由はログと応答の両方に残す
    const reason = describeError(error);
    console.error("[CRON] Usage rollup error:", reason);
    return NextResponse.json({ success: false, error: reason }, { status: 500 });
  }
}
