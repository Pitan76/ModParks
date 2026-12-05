"use server";

import { cookies, headers } from "next/headers";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import * as core from "@modparks/core/auth/trustedDevice";
import { trustedDeviceCookieOptions } from "@/lib/auth/trustedDevice";

/**
 * 信頼済みデバイスの Server Action。本体は core/auth/trustedDevice.ts にあり、
 * 画面は modparks-api の /api/app/trusted-devices/* から同じ本体を呼んでいる。
 * ここは互換のために残している薄いラッパで、認証と Cookie の読み書きだけを担う。
 */

/** いま使っているブラウザを信頼済みとして登録する。ログイン直後（2FA を通した後）に呼ぶ */
export async function rememberCurrentBrowser() {
  const { db, userId } = await getAuthenticatedDb();
  const token = await core.createTrustedDevice(db, userId, (await headers()).get("user-agent"));
  (await cookies()).set(core.TRUSTED_DEVICE_COOKIE, token, trustedDeviceCookieOptions());

  return { success: true };
}

/** 指定のブラウザの記憶を取り消す。今使っているブラウザなら Cookie も消す */
export async function revokeTrustedDevice(id: string) {
  const { db, userId } = await getAuthenticatedDb();
  await core.revokeTrustedDevice(db, userId, id);

  const store = await cookies();
  if (await core.shouldClearTrustedCookie(db, userId, store.get(core.TRUSTED_DEVICE_COOKIE)?.value)) store.delete(core.TRUSTED_DEVICE_COOKIE);
  return { success: true };
}

/** すべてのブラウザの記憶を取り消す。端末を失くしたときの一括操作 */
export async function revokeAllTrustedDevices() {
  const { db, userId } = await getAuthenticatedDb();
  await core.revokeAllTrustedDevices(db, userId);
  (await cookies()).delete(core.TRUSTED_DEVICE_COOKIE);

  return { success: true };
}
