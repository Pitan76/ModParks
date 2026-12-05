"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { getServerErrors } from "@/lib/i18n/serverErrors";
import * as settings from "@modparks/core/settings/userSettings";
import * as credentials from "@modparks/core/settings/credentials";

/**
 * 設定画面の Server Action。本体は core/settings にあり、画面は modparks-api の
 * /api/app/settings/* から同じ本体を呼んでいる。
 * ここは互換のために残している薄いラッパで、認証とキャッシュの無効化だけを担う。
 */

export const updateProfile = async (data: settings.ProfileFields) => {
  const { db, userId } = await getAuthenticatedDb();
  const result = await settings.updateProfile(db, userId, data);
  revalidatePath("/settings");
  revalidatePath("/profile");

  return result;
};

export const updateLocale = async (locale: "ja" | "en") => {
  const { db, userId } = await getAuthenticatedDb();
  const result = await settings.updateLocale(db, userId, locale);
  revalidatePath("/", "layout");

  return result;
};

export const updateAvatar = async (avatarUrl: string) => {
  const { db, userId } = await getAuthenticatedDb();
  const result = await settings.updateAvatar(db, userId, avatarUrl ?? "");
  revalidatePath("/settings");
  revalidatePath("/[locale]/profile/[username]", "page");

  return result;
};

export const generateApiKey = async (name: string) => {
  const { db, userId } = await getAuthenticatedDb();
  const result = await credentials.generateApiKey(db, userId, name);
  revalidatePath("/settings");

  return result;
};

export const deleteApiKey = async (id: string) => {
  const { db, userId } = await getAuthenticatedDb();
  const result = await credentials.deleteApiKey(db, userId, id);
  revalidatePath("/settings");

  return result;
};

async function disconnect(provider: credentials.OAuthProvider) {
  const { db, userId } = await getAuthenticatedDb();
  const result = await credentials.disconnectOAuthProvider(db, userId, provider);
  if (result.success) revalidatePath("/settings");

  return result;
}

export const disconnectGitHub = async () => disconnect("github");

export const disconnectGoogle = async () => disconnect("google");

export const toggleGithubVisibility = async (show: boolean) => {
  const { db, userId } = await getAuthenticatedDb();
  const result = await settings.toggleGithubVisibility(db, await getServerErrors(), userId, show);
  revalidatePath("/settings");
  revalidatePath("/profile");

  return result;
};

export const updatePostingSettings = async (
  projectStatus: settings.PostingSettings["projectStatus"],
  ideaStatus: settings.PostingSettings["ideaStatus"],
  projectBodyFormat: settings.PostingSettings["projectBodyFormat"],
  ideaBodyFormat: settings.PostingSettings["ideaBodyFormat"],
  commentBodyFormat: settings.PostingSettings["commentBodyFormat"],
  license: string,
  commentsEnabled: boolean,
  recipesEnabled: boolean
) => {
  const { db, userId } = await getAuthenticatedDb();
  const result = await settings.updatePostingSettings(db, userId, { projectStatus, ideaStatus, projectBodyFormat, ideaBodyFormat, commentBodyFormat, license, commentsEnabled, recipesEnabled });
  revalidatePath("/settings");

  return result;
};

export const updateIntegrations = async (modrinthKey: string, curseforgeUploadApiToken?: string) => {
  const { db, userId } = await getAuthenticatedDb();
  const result = await settings.updateIntegrations(db, userId, modrinthKey ?? "", curseforgeUploadApiToken);
  revalidatePath("/settings");

  return result;
};

export const completeOnboarding = async () => {
  const { db, userId } = await getAuthenticatedDb();
  const result = await settings.completeOnboarding(db, await getServerErrors(), userId);
  revalidatePath("/");

  return result;
};
