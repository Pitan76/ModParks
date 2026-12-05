/**
 * 「このブラウザを記憶する」の Next 側。本体は core/auth/trustedDevice.ts。
 * ここには Cookie（next/headers）に触れる部分だけを置く。
 */
import type { Database } from "@/lib/db";
import { TRUSTED_DEVICE_COOKIE, TRUSTED_DEVICE_MAX_AGE_SEC, isTrustedDevice } from "@modparks/core/auth/trustedDevice";

export * from "@modparks/core/auth/trustedDevice";

/** リクエストの Cookie を見て、このブラウザが信頼済みかを判定する */
export async function isTrustedBrowserRequest(db: Database, userId: string): Promise<boolean> {
  const { cookies } = await import("next/headers");
  const token = (await cookies()).get(TRUSTED_DEVICE_COOKIE)?.value;
  return isTrustedDevice(db, userId, token);
}

/** Cookie に信頼済みデバイスのトークンを載せる設定値 */
export function trustedDeviceCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TRUSTED_DEVICE_MAX_AGE_SEC,
  };
}
