import type { TrustTier } from "@modparks/core/db/schema";
import { sendAppAction } from "@/lib/http/appApi";

/**
 * 信頼スコアの管理操作のブラウザ側。以前の Server Action（lib/actions/adminTrust.ts）と同じ名前・引数・戻り値。
 * 失敗は { error } で返る（画面が翻訳キーとして表示している）。
 */
type ActionResult = { success: true } | { error: string };
const path = (userId: string, rest: string) => `/api/app/admin/trust/${encodeURIComponent(userId)}/${rest}`;

export const adjustTrustScore = (userId: string, delta: number, reason: string) =>
  sendAppAction<ActionResult>(path(userId, "adjust"), "POST", { delta, reason });

export const setTrustTierOverride = (userId: string, tier: TrustTier | null, reason: string, until?: Date | null) =>
  sendAppAction<ActionResult>(path(userId, "tier-override"), "POST", { tier, reason, until: until?.toISOString() ?? null });

export const setTrustFrozen = (userId: string, frozen: boolean, reason: string) =>
  sendAppAction<ActionResult>(path(userId, "frozen"), "POST", { frozen, reason });

export const reverseTrustEventAction = (userId: string, eventId: string, reason: string) =>
  sendAppAction<ActionResult>(path(userId, `events/${encodeURIComponent(eventId)}/reverse`), "POST", { reason });

export const recomputeTrustAction = (userId: string) => sendAppAction<ActionResult>(path(userId, "recompute"), "POST");

export const adjustTrustScores = (userIds: string[], delta: number, reason: string) =>
  sendAppAction<ActionResult>("/api/app/admin/trust/adjust", "POST", { userIds, delta, reason });
