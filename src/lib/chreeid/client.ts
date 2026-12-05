import * as core from "@modparks/core/chreeid/client";

/**
 * ChreeID のサーバ間 API（Next 側のアダプタ）。本体は core/chreeid/client.ts。
 * ここは process.env から設定を組み立てるだけ。
 */
export type { ChreeIdResponse } from "@modparks/core/chreeid/client";
export { serviceAccountPath } from "@modparks/core/chreeid/client";

/** @returns 未設定なら null */
export const chreeIdConfig = () => core.chreeIdConfigFrom({
  AUTH_CHREEID_ISSUER: process.env.AUTH_CHREEID_ISSUER,
  AUTH_CHREEID_ID: process.env.AUTH_CHREEID_ID,
  AUTH_CHREEID_SECRET: process.env.AUTH_CHREEID_SECRET,
});

/** ISSUER・ID・SECRET が揃っていれば true */
export function isChreeIdProvisioningEnabled(): boolean {
  return chreeIdConfig() !== null;
}

/**
 * 設定が揃っていることを前提に呼ぶ（isChreeIdProvisioningEnabled で確かめてから）。
 * @throws Error ChreeID に到達できなかった
 */
export function sendToChreeId(method: string, path: string, params: Record<string, string> = {}) {
  return core.sendToChreeId(chreeIdConfig()!, method, path, params);
}
