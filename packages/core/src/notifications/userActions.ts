import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { notifications, projectSubscriptions, developerSubscriptions, userSettings } from "@modparks/core/db/schema";
import { NOTIFICATION_TYPES } from "@modparks/core/notifications/types";
import { isValidDiscordWebhookUrl } from "@modparks/core/notifications/discord";

/**
 * 利用者自身による通知まわりの操作（既読・受信設定・購読）。
 * Next の Server Action と modparks-api の両方から呼ぶ。戻り値は移設前の Server Action と同じ形。
 */

/** 指定した通知を既読にする。他人の通知は条件で除外されるため触れない */
export async function markNotificationsRead(db: Database, userId: string, ids: string[]) {
  if (ids.length === 0) return { success: true };

  await db.update(notifications).set({ read: true })
    .where(and(eq(notifications.userId, userId), inArray(notifications.id, ids))).run();
  return { success: true };
}

export async function markAllNotificationsRead(db: Database, userId: string) {
  await db.update(notifications).set({ read: true })
    .where(and(eq(notifications.userId, userId), eq(notifications.read, false))).run();
  return { success: true };
}

/** 通知種別ごとの受信 ON/OFF と Webhook URL を保存する。未知の種別は保存しない */
export async function updateNotificationPrefs(db: Database, userId: string, prefs: Record<string, unknown>, discordWebhookUrl?: string | null) {
  const sanitized: Record<string, boolean> = {};
  for (const type of NOTIFICATION_TYPES) sanitized[type] = prefs[type] !== false;

  if (discordWebhookUrl && !isValidDiscordWebhookUrl(discordWebhookUrl)) return { success: false, error: "invalid_webhook" };
  const normalizedWebhook = discordWebhookUrl || null;

  await db.insert(userSettings)
    .values({ userId, notificationPrefs: sanitized, discordWebhookUrl: normalizedWebhook })
    .onConflictDoUpdate({ target: userSettings.userId, set: { notificationPrefs: sanitized, discordWebhookUrl: normalizedWebhook } })
    .run();
  return { success: true };
}

/** プロジェクトの購読（ベル）を切り替える */
export async function toggleProjectSubscription(db: Database, userId: string, projectId: string) {
  const where = and(eq(projectSubscriptions.projectId, projectId), eq(projectSubscriptions.userId, userId));
  const existing = await db.select({ userId: projectSubscriptions.userId }).from(projectSubscriptions).where(where).get();
  if (existing) {
    await db.delete(projectSubscriptions).where(where).run();
    return { success: true, subscribed: false };
  }

  await db.insert(projectSubscriptions).values({ projectId, userId }).run();
  return { success: true, subscribed: true };
}

/** 開発者の新プロジェクト通知の購読（プロフィールのベル）を切り替える。自分自身は購読できない */
export async function toggleDeveloperSubscription(db: Database, userId: string, developerId: string) {
  if (developerId === userId) return { success: false, subscribed: false };

  const where = and(eq(developerSubscriptions.developerId, developerId), eq(developerSubscriptions.subscriberId, userId));
  const existing = await db.select({ subscriberId: developerSubscriptions.subscriberId }).from(developerSubscriptions).where(where).get();
  if (existing) {
    await db.delete(developerSubscriptions).where(where).run();
    return { success: true, subscribed: false };
  }

  await db.insert(developerSubscriptions).values({ developerId, subscriberId: userId }).run();
  return { success: true, subscribed: true };
}
