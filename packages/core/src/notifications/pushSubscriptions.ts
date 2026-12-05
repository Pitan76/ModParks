import { and, eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { pushSubscriptions } from "@modparks/core/db/schema";

/**
 * ブラウザの PushManager 購読の保存と解除。
 */
export type PushSubscriptionInput = { endpoint: string; p256dh: string; auth: string };

/** 本文から購読を取り出す。欠けていれば null */
export function readPushSubscription(body: unknown): PushSubscriptionInput | null {
  const b = (typeof body === "object" && body !== null ? body : {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const { endpoint } = b;
  const p256dh = b.keys?.p256dh;
  const auth = b.keys?.auth;
  if (typeof endpoint !== "string" || typeof p256dh !== "string" || typeof auth !== "string") return null;
  if (!endpoint || !p256dh || !auth) return null;
  return { endpoint, p256dh, auth };
}

/** endpoint は unique。既存なら所有者と鍵を更新する（別ユーザーが同じ端末を使い回した場合も、最後の利用者に付け替える） */
export async function savePushSubscription(db: Database, userId: string, sub: PushSubscriptionInput): Promise<void> {
  await db.insert(pushSubscriptions)
    .values({ userId, endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId, p256dh: sub.p256dh, auth: sub.auth } })
    .run();
}

/** 本人の購読だけを削除できる */
export async function deletePushSubscription(db: Database, userId: string, endpoint: string): Promise<void> {
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint))).run();
}
