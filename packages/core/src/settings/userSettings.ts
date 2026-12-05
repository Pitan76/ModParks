import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { users, userProfiles, userSettings } from "@modparks/core/db/schema";
import type { ServerErrorTranslator } from "@modparks/core/i18n/serverErrors";

/**
 * 設定画面のプロフィール・言語・投稿の既定値・外部連携の保存。
 * Next の Server Action と modparks-api の両方から呼ぶ。戻り値は移設前の Server Action と同じ形。
 */

export type ProfileFields = { displayName: string; bio: string; avatarUrl: string; links: string };

export async function updateProfile(db: Database, userId: string, data: ProfileFields) {
  await db.update(userProfiles).set({
    displayName: data.displayName,
    bio: data.bio,
    avatarUrl: data.avatarUrl || null,
    links: data.links,
  }).where(eq(userProfiles.userId, userId));

  return { success: true };
}

export async function updateLocale(db: Database, userId: string, locale: "ja" | "en") {
  await db.update(userSettings).set({ locale }).where(eq(userSettings.userId, userId));

  return { success: true };
}

/** プロフィール上でアイコンをタップした際の即時反映。users.image も揃えて書き換える */
export async function updateAvatar(db: Database, userId: string, avatarUrl: string) {
  const url = avatarUrl.trim() || null;
  await db.update(userProfiles).set({ avatarUrl: url }).where(eq(userProfiles.userId, userId));
  await db.update(users).set({ image: url }).where(eq(users.id, userId));

  return { success: true };
}

/** userSettings.custom の 1 項目を書き換える。設定行が無い利用者は保存先が無いので失敗にする */
async function setCustomFlag(db: Database, t: ServerErrorTranslator, userId: string, key: string, value: boolean) {
  const settings = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).get();
  if (!settings) return { error: t("common.settingsNotFound") };

  const custom = { ...((settings.custom as Record<string, unknown>) || {}), [key]: value };
  await db.update(userSettings).set({ custom }).where(eq(userSettings.userId, userId));

  return { success: true };
}

export const toggleGithubVisibility = (db: Database, t: ServerErrorTranslator, userId: string, show: boolean) =>
  setCustomFlag(db, t, userId, "showGithubLink", show);

export const completeOnboarding = (db: Database, t: ServerErrorTranslator, userId: string) =>
  setCustomFlag(db, t, userId, "onboardingCompleted", true);

type Visibility = "draft" | "public" | "unlisted" | "private";
type BodyFormat = "markdown" | "plaintext" | "pukiwiki";

export type PostingSettings = {
  projectStatus: Visibility;
  ideaStatus: Visibility;
  projectBodyFormat: BodyFormat;
  ideaBodyFormat: BodyFormat;
  commentBodyFormat: BodyFormat;
  license: string;
  commentsEnabled: boolean;
  recipesEnabled: boolean;
};

const VISIBILITIES: readonly unknown[] = ["draft", "public", "unlisted", "private"];
const BODY_FORMATS: readonly unknown[] = ["markdown", "plaintext", "pukiwiki"];

/** API の入口から来る値は型を信用できないため、保存前に確かめる */
export function isPostingSettings(value: Record<string, unknown>): value is PostingSettings {
  return VISIBILITIES.includes(value.projectStatus) && VISIBILITIES.includes(value.ideaStatus)
    && BODY_FORMATS.includes(value.projectBodyFormat) && BODY_FORMATS.includes(value.ideaBodyFormat) && BODY_FORMATS.includes(value.commentBodyFormat)
    && typeof value.license === "string" && typeof value.commentsEnabled === "boolean" && typeof value.recipesEnabled === "boolean";
}

export async function updatePostingSettings(db: Database, userId: string, s: PostingSettings) {
  await db.update(userSettings).set({
    defaultProjectStatus: s.projectStatus,
    defaultIdeaStatus: s.ideaStatus,
    defaultProjectBodyFormat: s.projectBodyFormat,
    defaultIdeaBodyFormat: s.ideaBodyFormat,
    defaultCommentBodyFormat: s.commentBodyFormat,
    defaultLicense: s.license,
    defaultCommentsEnabled: s.commentsEnabled,
    defaultRecipesEnabled: s.recipesEnabled,
  }).where(eq(userSettings.userId, userId));

  return { success: true };
}

/** 外部サービスの API キー。CurseForge は未指定（undefined）なら既存の値を残す */
export async function updateIntegrations(db: Database, userId: string, modrinthKey: string, curseforgeUploadApiToken?: string) {
  await db.update(userSettings).set({
    modrinthApiKey: modrinthKey.trim() || null,
    ...(curseforgeUploadApiToken !== undefined ? { curseforgeUploadApiToken: curseforgeUploadApiToken.trim() || null } : {}),
  }).where(eq(userSettings.userId, userId));

  return { success: true };
}
