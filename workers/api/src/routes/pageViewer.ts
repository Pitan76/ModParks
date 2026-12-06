import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import { readClientIp } from "@modparks/core/rate-limit";
import { getProjectViewer, recordProjectView } from "@modparks/core/viewer/projectViewer";
import { getIdeaViewer } from "@modparks/core/viewer/ideaViewer";
import { getListViewer } from "@modparks/core/viewer/listViewer";
import type { ApiWorkerEnv } from "../env";
import { readSession } from "../session";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/** 公開ページから呼ぶので、未ログインでも答える（その場合は未ログインの値を返す） */
async function viewerOf(c: Ctx) {
  const db = getDb(c.env.DB);
  const session = c.env.AUTH_SECRET ? await readSession(db, c.req.raw, c.env.AUTH_SECRET) : null;
  return { db, userId: session?.userId ?? null };
}

/** GET /api/app/viewer/projects/:id[?versionId=] — プロジェクトのページのうち、閲覧者によって変わる値 */
async function getViewer(c: Ctx) {
  const { db, userId } = await viewerOf(c);
  const viewer = await getProjectViewer(db, c.req.param("id")!, userId, c.req.query("versionId"));
  if (!viewer) return c.json({ error: "Not Found" }, 404);
  return c.json(viewer, 200, { "Cache-Control": "private, no-store" });
}

type ViewerLoader = (db: ReturnType<typeof getDb>, id: string, userId: string | null) => Promise<object | null>;

/** GET /api/app/viewer/{ideas,lists}/:id — アイデア・リストのページのうち、閲覧者によって変わる値 */
const viewerRoute = (load: ViewerLoader) => async (c: Ctx) => {
  const { db, userId } = await viewerOf(c);
  const viewer = await load(db, c.req.param("id")!, userId);
  if (!viewer) return c.json({ error: "Not Found" }, 404);
  return c.json(viewer, 200, { "Cache-Control": "private, no-store" });
};

/**
 * POST /api/app/projects/:id/view — 閲覧の記録。ページの HTML は静的に配るため、ブラウザが表示後に送る。
 * 記録の成否は閲覧者に関係しないので、応答を待たせない。
 */
async function postView(c: Ctx) {
  const { db, userId } = await viewerOf(c);
  const ip = readClientIp(c.req.raw.headers);
  c.executionCtx.waitUntil(recordProjectView(db, c.req.param("id")!, userId, ip).catch((e) => console.error("[REWARD] Failed to record project view:", e)));
  return c.body(null, 204);
}

export function registerPageViewerApi(app: Hono<Env>) {
  app.get("/api/app/viewer/projects/:id", getViewer);
  app.post("/api/app/projects/:id/view", postView);
  app.get("/api/app/viewer/ideas/:id", viewerRoute(getIdeaViewer));
  app.get("/api/app/viewer/lists/:id", viewerRoute(getListViewer));
  app.all("/api/app/viewer/ideas/:id", (c: Context) => c.body(null, 405));
  app.all("/api/app/viewer/lists/:id", (c: Context) => c.body(null, 405));
  app.all("/api/app/viewer/projects/:id", (c: Context) => c.body(null, 405));
  app.all("/api/app/projects/:id/view", (c: Context) => c.body(null, 405));
}
