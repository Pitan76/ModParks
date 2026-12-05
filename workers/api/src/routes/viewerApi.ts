import type { Context, Hono } from "hono";
import type { ApiWorkerEnv } from "../env";
import * as viewer from "./viewer";
import * as collections from "./collections";
import { registerPushSubscriptionApi } from "./pushSubscriptions";
import { registerUserExportApi } from "./userExport";
import { registerUploadApi } from "./upload";
import { registerSettingsSectionsApi } from "./settingsSections";

type Env = { Bindings: ApiWorkerEnv };

/**
 * 閲覧者本人の操作（通知・購読・コレクション・ピン留め・通報）を登録する。
 *
 * index.ts の /api/app/collections（GET）より後に呼ぶこと。Hono は登録順に照合するため、
 * 先に 405 の受け皿を置くと GET まで 405 になる。
 */
export function registerViewerApi(app: Hono<Env>) {
  app.get("/api/app/notifications/feed", viewer.getNotificationFeed);
  registerPushSubscriptionApi(app);
  registerUserExportApi(app);
  registerUploadApi(app);
  registerSettingsSectionsApi(app);
  app.post("/api/app/notifications/read", viewer.postNotificationsRead);
  app.post("/api/app/notifications/read-all", viewer.postNotificationsReadAll);
  app.patch("/api/app/notification-prefs", viewer.patchNotificationPrefs);
  app.post("/api/app/projects/:id/subscription", viewer.postProjectSubscription);
  app.post("/api/app/users/:id/subscription", viewer.postDeveloperSubscription);
  app.get("/api/app/pins", viewer.getPins);
  app.post("/api/app/pins/toggle", viewer.postTogglePin);
  app.patch("/api/app/profile/show-ideas", viewer.patchShowIdeas);
  app.post("/api/app/reports", viewer.postReport);

  app.post("/api/app/collections", collections.postCollection);
  app.patch("/api/app/collections/:id", collections.patchCollection);
  app.delete("/api/app/collections/:id", collections.deleteCollection);
  app.post("/api/app/collections/:id/items/toggle", collections.postToggleItem);
  app.post("/api/app/collections/:id/items", collections.postItems);

  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of [
    "/api/app/notifications/feed", "/api/app/notifications/read", "/api/app/notifications/read-all", "/api/app/notification-prefs",
    "/api/app/projects/:id/subscription", "/api/app/users/:id/subscription",
    "/api/app/pins", "/api/app/pins/toggle", "/api/app/profile/show-ideas", "/api/app/reports",
    "/api/app/collections", "/api/app/collections/:id", "/api/app/collections/:id/items/toggle", "/api/app/collections/:id/items",
  ]) app.all(path, methodNotAllowed);
}
