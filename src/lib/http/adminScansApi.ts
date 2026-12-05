import type { ScanOverrideStatus } from "@modparks/core/admin/scanAppeals";
import { sendAppAction } from "@/lib/http/appApi";

/**
 * 異議申請の裁定とスキャン判定の上書きのブラウザ側。以前の Server Action と同じ名前・引数・戻り値。
 * 失敗は { error } で返る（画面が翻訳キーとして表示している）。
 */
export type { ScanOverrideStatus };
type Result = { success: true } | { error: string };

export const reviewScanAppeal = (appealId: string, decision: "approved" | "rejected", reviewNote?: string) =>
  sendAppAction<Result>(`/api/app/admin/scan-appeals/${encodeURIComponent(appealId)}/review`, "POST", { decision, reviewNote });

export const overrideScanStatus = (versionId: string, status: ScanOverrideStatus, note?: string) =>
  sendAppAction<Result>(`/api/app/admin/versions/${encodeURIComponent(versionId)}/scan-status`, "POST", { status, note });
