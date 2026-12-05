import type * as notifications from "@modparks/core/notifications/userActions";
import type * as collections from "@modparks/core/collections/manage";
import type * as pins from "@modparks/core/pins/manage";
import type { PinItemType } from "@modparks/core/pins/types";
import type { createReport as coreCreateReport, ReportTargetType } from "@modparks/core/reports/create";
import { sendAppAction } from "@/lib/http/appApi";

/**
 * 閲覧者本人の操作（通知・購読・コレクション・ピン留め・通報）のブラウザ側。modparks-api の /api/app/* を呼ぶ。
 *
 * 以前の Server Action（lib/actions/notification.ts・collection.ts・profilePins.ts・report.ts）と
 * 同じ名前・引数・戻り値にしてあり、画面側は import 先を変えるだけで済む。
 * Server Action の暗黙の再取得に頼っていた画面は、自分で router.refresh() すること。
 */
type Result<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;

const id = (value: string) => encodeURIComponent(value);

export const markNotificationsRead = (ids: string[]) =>
  sendAppAction<Result<typeof notifications.markNotificationsRead>>("/api/app/notifications/read", "POST", { ids });

export const markAllNotificationsRead = () =>
  sendAppAction<Result<typeof notifications.markAllNotificationsRead>>("/api/app/notifications/read-all", "POST");

export const updateNotificationPrefs = (prefs: Record<string, boolean>, discordWebhookUrl?: string | null) =>
  sendAppAction<Result<typeof notifications.updateNotificationPrefs>>("/api/app/notification-prefs", "PATCH", { prefs, discordWebhookUrl });

export const toggleProjectSubscription = (projectId: string) =>
  sendAppAction<Result<typeof notifications.toggleProjectSubscription>>(`/api/app/projects/${id(projectId)}/subscription`, "POST");

export const toggleDeveloperSubscription = (developerId: string) =>
  sendAppAction<Result<typeof notifications.toggleDeveloperSubscription>>(`/api/app/users/${id(developerId)}/subscription`, "POST");

export const createCollection = (name: string, description: string | null, visibility: collections.CollectionVisibility) =>
  sendAppAction<Result<typeof collections.createCollection>>("/api/app/collections", "POST", { name, description, visibility });

export const updateCollection = (collectionId: string, name: string, description: string | null, visibility: collections.CollectionVisibility) =>
  sendAppAction<Result<typeof collections.updateCollection>>(`/api/app/collections/${id(collectionId)}`, "PATCH", { name, description, visibility });

export const deleteCollection = (collectionId: string) =>
  sendAppAction<Result<typeof collections.deleteCollection>>(`/api/app/collections/${id(collectionId)}`, "DELETE");

export const toggleProjectInCollection = (collectionId: string, projectId: string) =>
  sendAppAction<Result<typeof collections.toggleProjectInCollection>>(`/api/app/collections/${id(collectionId)}/items/toggle`, "POST", { projectId });

export const addProjectsToCollection = (collectionId: string, projectIds: string[]) =>
  sendAppAction<Result<typeof collections.addProjectsToCollection>>(`/api/app/collections/${id(collectionId)}/items`, "POST", { projectIds });

export const togglePin = (itemType: PinItemType, itemId: string) =>
  sendAppAction<Result<typeof pins.togglePin>>("/api/app/pins/toggle", "POST", { itemType, itemId });

export const setShowIdeasOnProfile = (show: boolean) =>
  sendAppAction<Result<typeof pins.setShowIdeasOnProfile>>("/api/app/profile/show-ideas", "PATCH", { show });

/** 対象はフォームに同梱する（reason・detail と同じ本文で送るため） */
export function createReport(targetType: ReportTargetType, targetId: string, formData: FormData) {
  formData.set("targetType", targetType);
  formData.set("targetId", targetId);

  return sendAppAction<Result<typeof coreCreateReport>>("/api/app/reports", "POST", formData);
}
