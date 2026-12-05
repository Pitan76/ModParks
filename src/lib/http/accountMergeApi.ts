import type { MergeErrorKey, MergePreview } from "@modparks/core/account/merge/execute";
import { sendAppAction } from "@/lib/http/appApi";

/** 利用者自身によるアカウント統合のブラウザ側。modparks-api の /api/app/account-merge/* を呼ぶ */
export type MergeError = { error: MergeErrorKey | "invalidCode" };

const BASE = "/api/app/account-merge";

/** 統合される側でログインしている間に、統合用のコードを発行する */
export const issueMergeCode = () => sendAppAction<{ code: string; expiresInSec: number }>(`${BASE}/code`, "POST");

/** 統合先でコードを入力し、引き継ぐ件数を確かめる */
export const previewAccountMerge = (code: string) => sendAppAction<MergePreview | MergeError>(`${BASE}/preview`, "POST", { code });

export const mergeAccount = (code: string) => sendAppAction<{ success: true } | MergeError>(BASE, "POST", { code });

/** 連携の衝突から統合するとき、どちらのアカウントを残すか */
export type KeepSide = "current" | "other";

/** 連携の衝突のトークンで、引き継ぐ件数を確かめる */
export const previewLinkConflictMerge = (token: string, keep: KeepSide) =>
  sendAppAction<MergePreview | MergeError>(`${BASE}/link/preview`, "POST", { token, keep });

export const mergeLinkConflict = (token: string, keep: KeepSide) =>
  sendAppAction<{ success: true } | MergeError>(`${BASE}/link`, "POST", { token, keep });
