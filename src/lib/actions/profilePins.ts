"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import type { Database } from "@modparks/core/db/client";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { getDatabase } from "@/lib/db";
import { userProfiles } from "@modparks/core/db/schema";
import { eq } from "drizzle-orm";
import * as core from "@modparks/core/pins/manage";
import type { PinItemType, PinRef } from "@/lib/pins";

/**
 * ピン留めの Server Action。本体は core/pins/manage.ts にあり、
 * 画面は modparks-api の /api/app/pins* から同じ本体を呼んでいる。
 * ここは互換のために残している薄いラッパで、認証とキャッシュの無効化だけを担う。
 */

/** 現在のログインユーザーのピン留め一覧（表示順）を返す。未ログインなら空配列 */
export async function getMyPins(): Promise<PinRef[]> {
  const session = await auth();
  if (!session?.user?.id) return [];

  return core.listPins(await getDatabase(), session.user.id);
}

export async function togglePin(itemType: PinItemType, itemId: string) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.togglePin(db, userId, itemType, itemId);
  if (!("error" in result)) await revalidateProfile(db, userId);

  return result;
}

export async function setShowIdeasOnProfile(show: boolean) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.setShowIdeasOnProfile(db, userId, show);
  await revalidateProfile(db, userId);

  return result;
}

async function revalidateProfile(db: Database, userId: string) {
  const profile = await db.select({ username: userProfiles.username }).from(userProfiles).where(eq(userProfiles.userId, userId)).get();
  revalidatePath("/[locale]/profile/[username]", "page");
  if (!profile?.username) return;

  revalidatePath(`/ja/profile/${profile.username}`);
  revalidatePath(`/en/profile/${profile.username}`);
}
