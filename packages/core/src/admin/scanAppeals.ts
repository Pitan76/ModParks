import { touchProjectOfVersion } from "@modparks/core/projects/touch";
import { and, eq } from "drizzle-orm";
import { scanAppeals, versions } from "@modparks/core/db/schema";
import { REASON_MAX_LENGTH } from "@modparks/core/scan/appeal";
import { recordModerationAudit } from "@modparks/core/services/moderationAudit";
import { applyScanCleared, applyScanMalicious } from "@modparks/core/services/trustModeration";
import type { UserNotifyContext } from "@modparks/core/notifications/dispatch";
import { notifyAppealResult, notifyScanStatusChanged } from "@modparks/core/scan/appealNotify";

/**
 * 異議申請の裁定とスキャン判定の上書き（管理画面）。戻り値は移設前の Server Action と同じ。
 * 呼び出し側で管理者であることを確かめてから呼ぶ。
 */
export type ScanAdminContext = {
  adminId: string;
  /** 申請者・作者への通知に使う。db もここから取る */
  notify: UserNotifyContext;
  /** 確定検知へ上書きしたときの管理者通知先 */
  adminWebhookUrl: string | undefined;
};

/**
 * 管理者が異議を裁定する。
 *
 * 承認時はバージョンのスキャン状態を clean に上書きし、DL遮断を解除する。
 * 却下時はスキャン状態を変えず、判定を維持する。
 */
export async function reviewScanAppeal(
  ctx: ScanAdminContext,
  appealId: string,
  decision: "approved" | "rejected",
  reviewNote?: string
) {
  const { db } = ctx.notify;
  const userId = ctx.adminId;

  const appeal = await db.select().from(scanAppeals).where(eq(scanAppeals.id, appealId)).get();
  if (!appeal) return { error: "notFound" };
  if (appeal.status !== "pending") return { error: "alreadyReviewed" };

  const note = reviewNote?.trim() || null;

  await db.update(scanAppeals).set({
    status: decision,
    reviewNote: note,
    reviewedById: userId,
    reviewedAt: new Date(),
  }).where(eq(scanAppeals.id, appealId)).run();
  await touchProjectOfVersion(db, appeal.versionId);

  if (decision === "approved") {
    await db.update(versions)
      .set({ scanStatus: "clean" })
      .where(eq(versions.id, appeal.versionId))
      .run();

    // 誤検知だったので、確定検知で積んだ減点も取り消す
    await applyScanCleared(db, appeal.versionId, "scan appeal approved");
  }

  await notifyAppealResult(ctx.notify, appeal.versionId, appeal.appellantId, decision, note);

  await recordModerationAudit(
    db,
    decision === "approved" ? "scan_appeal_approve" : "scan_appeal_reject",
    appeal.versionId,
    userId,
    { appealId }
  );

  return { success: true };
}

/** 管理者が直接付け替えられる判定。pending / skipped へは戻せない */
export type ScanOverrideStatus = "clean" | "suspicious" | "malicious";

/**
 * 保留中の異議があれば、この上書きと同じ裁定で閉じる。
 * clean 化は申請が通ったのと同義なので approved、それ以外は rejected として決着させる。
 * 作者側に宙吊りの申請を残さないための処理。
 */
async function closePendingAppeal(
  notify: UserNotifyContext,
  versionId: string,
  status: ScanOverrideStatus,
  reviewNote: string | null,
  reviewerId: string,
): Promise<string | null> {
  const { db } = notify;
  const pending = await db
    .select({ id: scanAppeals.id, appellantId: scanAppeals.appellantId })
    .from(scanAppeals)
    .where(and(eq(scanAppeals.versionId, versionId), eq(scanAppeals.status, "pending")))
    .get();
  if (!pending) return null;

  const decision = status === "clean" ? "approved" : "rejected";
  await db.update(scanAppeals).set({
    status: decision,
    reviewNote,
    reviewedById: reviewerId,
    reviewedAt: new Date(),
  }).where(eq(scanAppeals.id, pending.id)).run();

  await notifyAppealResult(notify, versionId, pending.appellantId, decision, reviewNote);
  return pending.id;
}

/**
 * 異議申請を経ずに管理者がスキャン判定を上書きする。
 *
 * 誤検知に気づくのは作者だけとは限らず、申請が無いまま止まり続けるのを避けるため、
 * 管理画面のスキャンログから直接承認（clean 化）・再遮断できるようにしている。
 */
export async function overrideScanStatus(
  ctx: ScanAdminContext,
  versionId: string,
  status: ScanOverrideStatus,
  note?: string
) {
  const { db } = ctx.notify;
  const userId = ctx.adminId;

  const version = await db
    .select({ id: versions.id, scanStatus: versions.scanStatus })
    .from(versions)
    .where(eq(versions.id, versionId))
    .get();
  if (!version) return { error: "notFound" };
  if (version.scanStatus === status) return { error: "noChange" };

  const reviewNote = note?.trim().slice(0, REASON_MAX_LENGTH) || null;

  await db.update(versions).set({ scanStatus: status }).where(eq(versions.id, versionId)).run();
  await touchProjectOfVersion(db, versionId);

  if (status === "malicious") {
    await applyScanMalicious(db, versionId, reviewNote ?? "manual override", ctx.adminWebhookUrl);
  } else if (version.scanStatus === "malicious") {
    await applyScanCleared(db, versionId, reviewNote ?? "manual override");
  }

  const closedAppealId = await closePendingAppeal(ctx.notify, versionId, status, reviewNote, userId);

  await recordModerationAudit(db, "scan_override", versionId, userId, {
    from: version.scanStatus,
    to: status,
    note: reviewNote,
    closedAppealId,
  });

  // 手動判定で異常ステータスになった場合は作者に通知
  if (status === "suspicious" || status === "malicious") {
    await notifyScanStatusChanged(ctx.notify, versionId, status);
  }

  return { success: true };
}
