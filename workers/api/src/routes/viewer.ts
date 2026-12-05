import type { Context } from "hono";
import * as notifications from "@modparks/core/notifications/userActions";
import { getNotifications, getUnreadCount } from "@modparks/core/queries/notifications";
import { checkRateLimit, readClientIp } from "@modparks/core/rate-limit";
import * as pins from "@modparks/core/pins/manage";
import { isPinItemType } from "@modparks/core/pins/types";
import { createReport, isReportTargetType } from "@modparks/core/reports/create";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { respond } from "../appContext";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * 閲覧者本人の操作（通知・購読・ピン留め・通報）。以前は Server Action だった。
 * 本体は core にあり、ここは入口として認証と本文の確認だけを担う。
 */

/** 入口なので、壊れた本文は 500 にせず空として扱う */
const readJson = (c: Ctx) => c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));

const stringList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** ユーザー単位の上限。通常の画面遷移では当たらないが、暴走ループ等を頭打ちにする */
const FEED_RATE_LIMIT = 60;
const FEED_RATE_WINDOW_MS = 60_000;

/** GET /api/app/notifications/feed — ベル用の未読件数と最近の通知。以前は Next の /api/notifications/feed */
export async function getNotificationFeed(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const limit = await checkRateLimit(auth.db, "notifications-get", FEED_RATE_LIMIT, FEED_RATE_WINDOW_MS, auth.userId, readClientIp(c.req.raw.headers));
  if (!limit.success) return c.json({ error: "Too many requests" }, 429);

  const [unreadCount, items] = await Promise.all([getUnreadCount(auth.db, auth.userId), getNotifications(auth.db, auth.userId, 15)]);
  return c.json({ unreadCount, items }, 200, { "Cache-Control": "private, no-store" });
}

/** POST /api/app/notifications/read — 本文は { ids } */
export async function postNotificationsRead(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { ids } = await readJson(c);

  return respond(c, await notifications.markNotificationsRead(auth.db, auth.userId, stringList(ids)));
}

/** POST /api/app/notifications/read-all */
export async function postNotificationsReadAll(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await notifications.markAllNotificationsRead(auth.db, auth.userId));
}

/** PATCH /api/app/notification-prefs — 本文は { prefs, discordWebhookUrl } */
export async function patchNotificationPrefs(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { prefs, discordWebhookUrl } = await readJson(c);
  const webhook = typeof discordWebhookUrl === "string" ? discordWebhookUrl : null;

  return respond(c, await notifications.updateNotificationPrefs(auth.db, auth.userId, isRecord(prefs) ? prefs : {}, webhook));
}

/** POST /api/app/projects/:id/subscription — 購読の切り替え */
export async function postProjectSubscription(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await notifications.toggleProjectSubscription(auth.db, auth.userId, c.req.param("id")!));
}

/** POST /api/app/users/:id/subscription — 開発者の新プロジェクト通知の切り替え */
export async function postDeveloperSubscription(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await notifications.toggleDeveloperSubscription(auth.db, auth.userId, c.req.param("id")!));
}

/** GET /api/app/pins — 本人のピン留め一覧 */
export async function getPins(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return c.json(await pins.listPins(auth.db, auth.userId), 200, { "Cache-Control": "private, no-store" });
}

/** POST /api/app/pins/toggle — 本文は { itemType, itemId } */
export async function postTogglePin(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { itemType, itemId } = await readJson(c);
  if (!isPinItemType(itemType) || typeof itemId !== "string") return c.json({ error: "invalid_pin" }, 400);

  return respond(c, await pins.togglePin(auth.db, auth.userId, itemType, itemId));
}

/** PATCH /api/app/profile/show-ideas — 本文は { show } */
export async function patchShowIdeas(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { show } = await readJson(c);

  return respond(c, await pins.setShowIdeasOnProfile(auth.db, auth.userId, show === true));
}

/** POST /api/app/reports — フォームは targetType・targetId・reason・detail */
export async function postReport(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const form = await c.req.formData();
  const targetType = form.get("targetType");
  const targetId = form.get("targetId");
  if (!isReportTargetType(targetType) || typeof targetId !== "string" || !targetId) return c.json({ error: "invalid_target" }, 400);

  return respond(c, await createReport({ db: auth.db, adminWebhookUrl: c.env.DISCORD_WEBHOOK_URL }, auth.userId, targetType, targetId, form));
}
