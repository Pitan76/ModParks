import type { AppSettings } from "@modparks/core/config/appSettings";
import type { updateAppSettings as coreUpdateAppSettings } from "@modparks/core/admin/settings";
import { sendAppAction } from "@/lib/http/appApi";
import { sendAdminAction } from "@/lib/http/adminApi";

/** 管理画面のタグ・プラットフォーム・アプリ設定のブラウザ側。以前の Server Action と同じ名前・引数・戻り値 */
type Success = { success: boolean };
const id = (value: string) => encodeURIComponent(value);

export const createTag = (name: string, slug: string, description?: string) =>
  sendAdminAction<Success>("/api/app/admin/tags", "POST", { name, slug, description });

export const updateTag = (tagId: string, name: string, slug: string, description?: string) =>
  sendAdminAction<Success>(`/api/app/admin/tags/${id(tagId)}`, "PATCH", { name, slug, description });

export const deleteTag = (tagId: string) => sendAdminAction<Success>(`/api/app/admin/tags/${id(tagId)}`, "DELETE");

export const createPlatform = (name: string, slug: string, iconUrl?: string) =>
  sendAdminAction<Success>("/api/app/admin/platforms", "POST", { name, slug, iconUrl });

export const updatePlatform = (platformId: string, name: string, slug: string, iconUrl?: string) =>
  sendAdminAction<Success>(`/api/app/admin/platforms/${id(platformId)}`, "PATCH", { name, slug, iconUrl });

export const deletePlatform = (platformId: string) => sendAdminAction<Success>(`/api/app/admin/platforms/${id(platformId)}`, "DELETE");

/** 失敗は { error } で返る（画面がその形で分岐している）ため、例外にしない送信を使う */
export const updateAppSettings = (input: Partial<AppSettings>) =>
  sendAppAction<Awaited<ReturnType<typeof coreUpdateAppSettings>>>("/api/app/admin/app-settings", "PATCH", input);
