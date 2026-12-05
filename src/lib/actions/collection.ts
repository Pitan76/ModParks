"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { userNotifyContext } from "@/lib/notifications/notify";
import * as core from "@modparks/core/collections/manage";

/**
 * コレクションの Server Action。本体は core/collections/manage.ts にあり、
 * 画面は modparks-api の /api/app/collections/* から同じ本体を呼んでいる。
 * ここは互換のために残している薄いラッパで、認証とキャッシュの無効化だけを担う。
 */

export async function createCollection(name: string, description: string | null, visibility: core.CollectionVisibility) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.createCollection(db, userId, name, description, visibility);
  revalidatePath("/[locale]/profile/[username]", "page");

  return result;
}

export async function updateCollection(id: string, name: string, description: string | null, visibility: core.CollectionVisibility) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.updateCollection(db, userId, id, name, description, visibility);
  revalidatePath("/[locale]/profile/[username]", "page");
  revalidatePath("/[locale]/lists/[id]", "page");

  return result;
}

export async function deleteCollection(id: string) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.deleteCollection(db, userId, id);
  revalidatePath("/[locale]/profile/[username]", "page");

  return result;
}

export async function toggleProjectInCollection(collectionId: string, projectId: string) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.toggleProjectInCollection(await userNotifyContext(db), userId, collectionId, projectId);
  revalidatePath("/[locale]/lists/[id]", "page");

  return result;
}

/** 複数プロジェクトをまとめて追加する（カートからの一括保存用） */
export async function addProjectsToCollection(collectionId: string, projectIds: string[]) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.addProjectsToCollection(await userNotifyContext(db), userId, collectionId, projectIds);
  revalidatePath("/[locale]/lists/[id]", "page");

  return result;
}
