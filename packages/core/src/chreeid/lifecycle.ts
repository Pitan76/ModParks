import { sendToChreeId, serviceAccountPath, type ChreeIdConfig } from "@modparks/core/chreeid/client";

/**
 * ModParks 側のパスワード変更・退会を ChreeID へ写す。
 * どちらも ChreeID の失敗で ModParks の操作を止めないため、外部 I/O の境界で握る。
 */

/**
 * 変更されたパスワードを ChreeID 側へ写す。引き取り済み（409）なら本人のものなので触らない。
 * @param config 未設定（null）なら何もしない
 */
export async function syncChreeIdPassword(config: ChreeIdConfig | null, userId: string, passwordHash: string): Promise<void> {
  if (!config) return;

  try {
    const { status } = await sendToChreeId(config, "PUT", `${serviceAccountPath(userId)}/password`, { password_hash: passwordHash });
    if (status !== 204 && status !== 404 && status !== 409) console.warn("[ChreeID] password sync status:", userId, status);
  } catch (e: unknown) {
    console.warn("[ChreeID] password sync failed:", userId, e);
  }
}

/**
 * ModParks のアカウントが消えたときに呼ぶ。ChreeID 側はログインできない状態になる。
 * @param config 未設定（null）なら何もしない
 */
export async function deactivateChreeId(config: ChreeIdConfig | null, userId: string): Promise<void> {
  if (!config) return;

  try {
    await sendToChreeId(config, "DELETE", serviceAccountPath(userId));
  } catch (e: unknown) {
    console.warn("[ChreeID] deactivate failed:", userId, e);
  }
}

/** ChreeID 側のサービスアカウントの付け替えの結果 */
export type ChreeIdMoveResult = "moved" | "taken" | "failed";

/**
 * アカウント統合で ModParks の利用者 ID が変わったとき、ChreeID 側のサービスアカウントを付け替える。
 * sub は変わらないため、ModParks の紐付け（account 表）はそのまま統合先へ移せる。
 * @param config 未設定（null）なら付け替えられない（failed）
 * @returns 付け替え先が既にサービスアカウントを持っていれば taken。それ以外の失敗は failed
 */
export async function moveChreeIdServiceUser(config: ChreeIdConfig | null, fromUserId: string, toUserId: string): Promise<ChreeIdMoveResult> {
  if (!config) return "failed";

  try {
    const { status } = await sendToChreeId(config, "PUT", `${serviceAccountPath(fromUserId)}/service-user-id`, { new_service_user_id: toUserId });
    if (status === 200) return "moved";
    if (status === 409) return "taken";
    console.warn("[ChreeID] service user move status:", fromUserId, status);
    return "failed";
  } catch (e: unknown) {
    console.warn("[ChreeID] service user move failed:", fromUserId, e);
    return "failed";
  }
}
