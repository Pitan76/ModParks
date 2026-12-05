"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import * as core from "@modparks/core/notifications/userActions";

/**
 * 通知まわりの Server Action。本体は core/notifications/userActions.ts にあり、
 * 画面は modparks-api の /api/app/notifications/* から同じ本体を呼んでいる。
 * ここは互換のために残している薄いラッパで、認証とキャッシュの無効化だけを担う。
 */

export async function markNotificationsRead(ids: string[]) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.markNotificationsRead(db, userId, ids);
  revalidatePath("/[locale]/notifications", "page");

  return result;
}

export async function markAllNotificationsRead() {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.markAllNotificationsRead(db, userId);
  revalidatePath("/[locale]/notifications", "page");

  return result;
}

export async function updateNotificationPrefs(prefs: Record<string, boolean>, discordWebhookUrl?: string | null) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.updateNotificationPrefs(db, userId, prefs, discordWebhookUrl);
  if (result.success) revalidatePath("/[locale]/settings", "page");

  return result;
}

export async function toggleProjectSubscription(projectId: string) {
  const { db, userId } = await getAuthenticatedDb();

  return core.toggleProjectSubscription(db, userId, projectId);
}

export async function toggleDeveloperSubscription(developerId: string) {
  const { db, userId } = await getAuthenticatedDb();

  return core.toggleDeveloperSubscription(db, userId, developerId);
}
