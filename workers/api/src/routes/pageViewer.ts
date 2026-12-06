import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import { readClientIp } from "@modparks/core/rate-limit";
import { getProjectViewer, recordProjectView } from "@modparks/core/viewer/projectViewer";
import { getIdeaViewer } from "@modparks/core/viewer/ideaViewer";
import { getListViewer } from "@modparks/core/viewer/listViewer";
import { getProfileViewer } from "@modparks/core/viewer/profileViewer";
import { getProfileOwnerExtras } from "@modparks/core/profile/ownerExtras";
import { listProjectCards } from "@modparks/core/queries/projectList";
import { listIdeaCards } from "@modparks/core/queries/ideaList";
import { projectDetailPage } from "@modparks/core/pages/public/projectDetail";
import { ideaDetailPage } from "@modparks/core/pages/public/ideaDetail";
import { localeToFileMap } from "@modparks/core/i18n/locales";
import { requireSession } from "../requireSession";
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

/** GET /api/app/profile/owner-extras?locale= — 本人のプロフィールに足す未公開分（本人のみ） */
async function getOwnerExtras(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  return c.json(await getProfileOwnerExtras(auth.db, auth.userId, c.req.query("locale")), 200, { "Cache-Control": "private, no-store" });
}

/**
 * GET /api/app/lists/projects — プロジェクト一覧（検索・絞り込み・ページ送り）。ページはビルド時に条件なしの一覧を持ち、
 * 条件付きの一覧と最新の一覧はブラウザがここから取る。author=me のためにセッションを読むので共有キャッシュはしない。
 */
async function getProjectList(c: Ctx) {
  const { db, userId } = await viewerOf(c);
  const query = new URL(c.req.url).searchParams;
  return c.json(await listProjectCards(db, query, userId, query.get("locale") ?? undefined), 200, { "Cache-Control": "private, no-store" });
}

/** GET /api/app/lists/ideas — アイデア一覧。扱いは /api/app/lists/projects と同じ */
async function getIdeaList(c: Ctx) {
  const { db, userId } = await viewerOf(c);
  return c.json(await listIdeaCards(db, new URL(c.req.url).searchParams, userId), 200, { "Cache-Control": "private, no-store" });
}

/**
 * GET /api/app/public/projects/:slug?locale= — HTML の無い詳細ページ（下書き・非公開・ビルド後の新規）の本文。
 * 下書き・非公開は編集できる人にだけ返すため、共有キャッシュはしない。
 */
async function getProjectDetail(c: Ctx) {
  const requested = c.req.query("locale") ?? "";
  if (!Object.hasOwn(localeToFileMap, requested)) return c.json({ error: "Bad Request" }, 400);
  const { db, userId } = await viewerOf(c);
  const result = await projectDetailPage(db, c.req.param("slug") ?? "", requested, userId);
  if (result.status === "notFound") return c.json({ error: "Not Found" }, 404, { "Cache-Control": "private, no-store" });
  return c.json(result, 200, { "Cache-Control": "private, no-store" });
}

/** 一度に読むコメントのスレッド数の上限（ページの「もっと見る」で増える） */
const MAX_COMMENT_THREADS = 500;

/** GET /api/app/public/ideas/:id?locale=&commentsLimit= — HTML の無いアイデアのページの本文。扱いは projects と同じ */
async function getIdeaDetail(c: Ctx) {
  const requested = c.req.query("locale") ?? "";
  if (!Object.hasOwn(localeToFileMap, requested)) return c.json({ error: "Bad Request" }, 400);
  const commentsLimit = Math.min(Math.max(Number(c.req.query("commentsLimit")) || 20, 1), MAX_COMMENT_THREADS);
  const { db, userId } = await viewerOf(c);
  const result = await ideaDetailPage(db, c.req.param("id") ?? "", userId, { commentsLimit, locale: requested });
  if (result.status === "notFound") return c.json({ error: "Not Found" }, 404, { "Cache-Control": "private, no-store" });
  return c.json(result, 200, { "Cache-Control": "private, no-store" });
}

export function registerPageViewerApi(app: Hono<Env>) {
  app.get("/api/app/viewer/projects/:id", getViewer);
  app.post("/api/app/projects/:id/view", postView);
  app.get("/api/app/viewer/ideas/:id", viewerRoute(getIdeaViewer));
  app.get("/api/app/viewer/lists/:id", viewerRoute(getListViewer));
  app.get("/api/app/viewer/profiles/:id", viewerRoute(getProfileViewer));
  app.get("/api/app/profile/owner-extras", getOwnerExtras);
  app.get("/api/app/lists/projects", getProjectList);
  app.get("/api/app/lists/ideas", getIdeaList);
  app.get("/api/app/public/projects/:slug", getProjectDetail);
  app.all("/api/app/public/projects/:slug", (c: Context) => c.body(null, 405));
  app.get("/api/app/public/ideas/:id", getIdeaDetail);
  app.all("/api/app/public/ideas/:id", (c: Context) => c.body(null, 405));
  app.all("/api/app/lists/projects", (c: Context) => c.body(null, 405));
  app.all("/api/app/lists/ideas", (c: Context) => c.body(null, 405));
  app.all("/api/app/viewer/profiles/:id", (c: Context) => c.body(null, 405));
  app.all("/api/app/profile/owner-extras", (c: Context) => c.body(null, 405));
  app.all("/api/app/viewer/ideas/:id", (c: Context) => c.body(null, 405));
  app.all("/api/app/viewer/lists/:id", (c: Context) => c.body(null, 405));
  app.all("/api/app/viewer/projects/:id", (c: Context) => c.body(null, 405));
  app.all("/api/app/projects/:id/view", (c: Context) => c.body(null, 405));
}
