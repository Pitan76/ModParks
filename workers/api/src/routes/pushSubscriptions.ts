import type { Context, Hono } from "hono";
import * as push from "@modparks/core/notifications/pushSubscriptions";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * Web Push の購読（/api/app/notifications/push）。以前は Next の /api/notifications/push だった。
 * 応答の形は移設前と同じ。
 */
const readJson = (c: Ctx) => c.req.json<unknown>().catch(() => undefined);

/** VAPID 公開鍵。クライアントの購読に必要で、公開鍵なので認証は求めない */
function getVapidKey(c: Ctx) {
  const key = c.env.VAPID_PUBLIC_KEY;
  if (!key) return c.json({ error: "Push not configured" }, 503);
  return c.json({ vapidPublicKey: key });
}

async function postSubscription(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const body = await readJson(c);
  if (body === undefined) return c.json({ error: "Invalid JSON" }, 400);

  const sub = push.readPushSubscription(body);
  if (!sub) return c.json({ error: "Invalid subscription" }, 400);
  await push.savePushSubscription(auth.db, auth.userId, sub);
  return c.json({ success: true });
}

async function deleteSubscription(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const body = (await readJson(c)) as { endpoint?: unknown } | undefined;
  if (body === undefined) return c.json({ error: "Invalid JSON" }, 400);
  if (typeof body?.endpoint !== "string" || !body.endpoint) return c.json({ error: "endpoint required" }, 400);

  await push.deletePushSubscription(auth.db, auth.userId, body.endpoint);
  return c.json({ success: true });
}

export function registerPushSubscriptionApi(app: Hono<Env>) {
  const path = "/api/app/notifications/push";
  app.get(path, getVapidKey);
  app.post(path, postSubscription);
  app.delete(path, deleteSubscription);
  app.all(path, (c: Context) => c.body(null, 405));
}
