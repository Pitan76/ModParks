import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import { checkRateLimit, readClientIp } from "@modparks/core/rate-limit";
import { proxyImage } from "@modparks/core/media/imageProxy";
import type { ApiWorkerEnv } from "../env";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * 認証の要らない小さな公開エンドポイント。以前は Next のルートで、URL はそのまま引き継ぐ
 * （/api/image-proxy は描画済みの HTML に、/api/health は外部の死活監視に埋め込まれているため）。
 */

/** 正常な閲覧（1ページに数十枚の画像）を妨げない範囲の、IP 単位の上限 */
const IMAGE_PROXY_LIMIT = 300;
const IMAGE_PROXY_WINDOW_MS = 60 * 1000;

function getImageProxy(c: Ctx) {
  const allowAttempt = async () =>
    (await checkRateLimit(getDb(c.env.DB), "image-proxy", IMAGE_PROXY_LIMIT, IMAGE_PROXY_WINDOW_MS, undefined, readClientIp(c.req.raw.headers))).success;
  return proxyImage(c.req.query("url"), allowAttempt);
}

export function registerPublicUtilityApi(app: Hono<Env>) {
  app.get("/api/image-proxy", getImageProxy);
  app.get("/api/health", (c) => c.json({ status: "ok" }));
  app.all("/api/image-proxy", (c: Context) => c.body(null, 405));
  app.all("/api/health", (c: Context) => c.body(null, 405));
}
