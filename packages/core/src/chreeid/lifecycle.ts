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
