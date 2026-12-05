import { after } from "next/server";
import { cookies, headers } from "next/headers";
import type { AuthDeps } from "@modparks/core/auth/authjs/deps";
import { TRUSTED_DEVICE_COOKIE } from "@modparks/core/auth/trustedDevice";
import { readClientIp } from "@modparks/core/rate-limit";
import { getDatabase } from "@/lib/db";
import { getSettingsKV } from "@/lib/kv";
import { getAuthWorker } from "@/lib/services/auth";
import { chreeIdConfig } from "@/lib/chreeid/client";
import { getRpContext } from "@/lib/webauthn/config";
import { clearChallenge, getChallenge, setChallenge } from "@/lib/webauthn/challenge";

/**
 * Next 側で Auth.js の部品を揃える。/api/auth/* 自体は modparks-api が受けるが、
 * 画面の auth() と開発時のサインインのためにここでも同じ設定を組む。
 */
export async function nextAuthDeps(): Promise<AuthDeps> {
  return {
    db: await getDatabase(),
    settingsKv: await getSettingsKV(),
    authWorker: getAuthWorker,
    secrets: {
      github: { id: process.env.AUTH_GITHUB_ID, secret: process.env.AUTH_GITHUB_SECRET },
      google: { id: process.env.AUTH_GOOGLE_ID, secret: process.env.AUTH_GOOGLE_SECRET },
      resendKey: process.env.AUTH_RESEND_KEY,
      chreeId: chreeIdConfig(),
    },
    authSecret: process.env.AUTH_SECRET ?? "",
    request: async () => ({
      clientIp: readClientIp(await headers()),
      trustedDeviceToken: (await cookies()).get(TRUSTED_DEVICE_COOKIE)?.value,
      rp: await getRpContext(),
      // OAuth のコールバックは modparks-api が受ける。Next は auth() でセッションを読むだけで、連携の衝突は起きない
      sessionUserId: null,
      challenge: { get: () => getChallenge("auth"), set: (v) => setChallenge("auth", v), clear: () => clearChallenge("auth") },
    }),
    defer: (task) => after(task),
  };
}
