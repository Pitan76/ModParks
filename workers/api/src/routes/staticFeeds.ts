import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import { buildProjectsRss } from "@modparks/core/feed/projectsRss";
import { safeContentTypeForKey, UPLOAD_TYPES } from "@modparks/core/upload/fileTypes";
import type { ApiWorkerEnv } from "../env";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/** GET /feed.xml — 新着・更新プロジェクトの RSS。リーダーの定期取得を共有キャッシュで受け、Worker を動かさない */
async function getFeed(c: Ctx) {
  const xml = await buildProjectsRss(getDb(c.env.DB));
  return c.body(xml, 200, {
    "Content-Type": "application/rss+xml; charset=utf-8",
    "Cache-Control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400",
  });
}

/**
 * GET /api/r2/* — R2_PUBLIC_URL 未設定の環境で、アップロード済みファイルを配る。
 * アップロード側（presign / direct）が受け付けるプレフィックスだけを公開する。
 */
async function getR2Object(c: Ctx) {
  const key = decodeURIComponent(new URL(c.req.url).pathname.slice("/api/r2/".length));
  if (!UPLOAD_TYPES.some((type) => key.startsWith(`${type}/`))) return c.text("Forbidden", 403);

  const object = await c.env.modparks_storage.get(key);
  if (!object) return c.text("Not Found", 404);

  // 保存済みの Content-Type はアップロード時にクライアントが指定した値なので信用しない。
  // そのまま返すと text/html を保存するだけで自オリジン上の HTML として描画されるため、
  // 画像として安全に返せる拡張子のみ本来の型を付け、それ以外は必ずダウンロード扱いにする。
  const contentType = safeContentTypeForKey(key);
  const headers: Record<string, string> = {
    "Content-Type": contentType ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    etag: object.httpEtag,
  };
  if (!contentType) headers["Content-Disposition"] = "attachment";
  return c.body(object.body, 200, headers);
}

export function registerStaticFeedsApi(app: Hono<Env>) {
  app.get("/feed.xml", getFeed);
  app.get("/api/r2/*", getR2Object);
  app.all("/feed.xml", (c: Context) => c.body(null, 405));
  app.all("/api/r2/*", (c: Context) => c.body(null, 405));
}
