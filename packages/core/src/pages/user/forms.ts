import { eq } from "drizzle-orm";
import { tags, userSettings } from "@modparks/core/db/schema";
import { getNotifications, countNotifications } from "@modparks/core/queries/notifications";
import { selectPlatforms, selectTags } from "@modparks/core/queries/masterData";
import { findProjectPostBySlug } from "@modparks/core/queries/post";
import { loadVersionUploadContext } from "@modparks/core/projects/versionUploadContext";
import { getPreviousVersionSettings } from "@modparks/core/projects/previousVersionSettings";
import type { UserPageContext } from "./context";

/** 通知一覧と、作成・インポート系のフォームの初期値 */

const NOTIFICATIONS_PER_PAGE = 20;

export async function notificationsPage({ db, userId, query }: UserPageContext) {
  const page = Math.max(1, parseInt(query.get("page") ?? "") || 1);
  const limit = Math.min(Math.max(parseInt(query.get("limit") ?? "") || NOTIFICATIONS_PER_PAGE, 10), 80);
  const [items, totalCount] = await Promise.all([
    getNotifications(db, userId, limit, (page - 1) * limit),
    countNotifications(db, userId),
  ]);
  return { items, totalCount, page, limit };
}

const settingsOf = (db: UserPageContext["db"], userId: string) =>
  db.select().from(userSettings).where(eq(userSettings.userId, userId)).get();

/** 設定が無い利用者は既定値で始める */
export async function newProjectPage({ db, userId, curseforgeConsoleKeySet }: UserPageContext) {
  const [availableTags, settings] = await Promise.all([db.select().from(tags).all(), settingsOf(db, userId)]);
  return {
    availableTags,
    defaultLicense: settings?.defaultLicense || "All Rights Reserved",
    defaultBodyFormat: settings?.defaultProjectBodyFormat || "markdown",
    hasModrinthKey: !!settings?.modrinthApiKey,
    hasCurseForgeKey: curseforgeConsoleKeySet,
  };
}

export async function importProjectsPage({ db, userId }: UserPageContext) {
  const settings = await settingsOf(db, userId);
  return { hasModrinthKey: !!settings?.modrinthApiKey, hasCurseForgeKey: !!settings?.curseforgeVerifiedAt };
}

export async function newIdeaPage({ db, userId }: UserPageContext) {
  const [availableTags, availablePlatforms, settings] = await Promise.all([selectTags(db), selectPlatforms(db), settingsOf(db, userId)]);
  return {
    availableTags, availablePlatforms,
    defaultVisibility: settings?.defaultIdeaStatus || "public",
    defaultBodyFormat: settings?.defaultIdeaBodyFormat || "markdown",
  };
}

/** プロジェクトが無ければ null（画面は「見つからない」を出す） */
export async function newVersionPage({ db, userId, query }: UserPageContext) {
  const slug = query.get("slug") ?? "";
  const project = await findProjectPostBySlug(db, slug);
  if (!project) return null;
  const [uploadContext, previousSettings] = await Promise.all([
    loadVersionUploadContext(db, project, userId),
    getPreviousVersionSettings(db, slug),
  ]);
  return { uploadContext, previousSettings };
}
