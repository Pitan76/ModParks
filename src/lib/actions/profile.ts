"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { getDatabase } from "@/lib/db";
import { updateProfileForm } from "@modparks/core/profile/edit";
import { listFollows, type FollowListType } from "@modparks/core/profile/follows";

/**
 * プロフィールの Server Action。本体は core/profile にあり、画面は modparks-api の
 * /api/app/* から同じ本体を呼んでいる。互換のために残している薄いラッパ。
 */

export async function updateProfile(formData: FormData) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await updateProfileForm(db, userId, formData);
  if ("success" in result) revalidatePath("/profile");

  return result;
}

export async function getFollowList(targetUsername: string, type: FollowListType) {
  const list = await listFollows(await getDatabase(), targetUsername, type);
  if (!list) throw new Error("User not found");

  return list;
}
