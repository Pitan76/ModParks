import { count, eq } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import type { Database } from "@modparks/core/db/client";
import { reports } from "@modparks/core/db/schema";
import { createReportSchema } from "@modparks/core/validations";
import { buildReportQueueEmbed, sendTrustAlert } from "@modparks/core/services/trustAlert";

export type ReportTargetType = "project" | "idea" | "comment" | "user";

const TARGET_TYPES: readonly string[] = ["project", "idea", "comment", "user"];

/** API の入口から来る値は型を信用できないため、保存前に確かめる */
export function isReportTargetType(value: unknown): value is ReportTargetType {
  return typeof value === "string" && TARGET_TYPES.includes(value);
}

/** 管理者通知の宛先（秘密値 DISCORD_WEBHOOK_URL）。呼び出し側が環境から取って渡す */
export type ReportContext = { db: Database; adminWebhookUrl: string | undefined };

/**
 * 通報が入ったことを管理者へ即時に知らせる。
 * 通報だけでは何も自動で起きないため、気づかれないと放置される。
 * 外部（Discord）への送信の失敗で通報そのものを失敗させないよう、ここで握る。
 */
async function notifyNewReport(ctx: ReportContext) {
  try {
    const pending = await ctx.db.select({ total: count() }).from(reports).where(eq(reports.status, "pending")).get();
    await sendTrustAlert(ctx.adminWebhookUrl, buildReportQueueEmbed({ pending: Number(pending?.total ?? 1), reminder: false }));
  } catch (e) {
    console.error("Failed to notify new report:", e);
  }
}

/** 利用者がプロジェクト・アイデア・コメント・ユーザーを通報する。戻り値は移設前の Server Action と同じ形 */
export async function createReport(ctx: ReportContext, userId: string, targetType: ReportTargetType, targetId: string, formData: FormData) {
  const parsed = createReportSchema.safeParse({ reason: formData.get("reason"), detail: formData.get("detail") });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  await ctx.db.insert(reports).values({
    id:         createId(),
    reason:     parsed.data.reason,
    detail:     parsed.data.detail || null,
    reporterId: userId,
    targetType,
    projectId:  targetType === "project" ? targetId : null,
    ideaId:     targetType === "idea" ? targetId : null,
    commentId:  targetType === "comment" ? targetId : null,
    userId:     targetType === "user" ? targetId : null,
  }).run();

  await notifyNewReport(ctx);
  return { success: true };
}
