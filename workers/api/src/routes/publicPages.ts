import type { Context, Hono } from "hono";
import type { Database } from "@modparks/core/db/client";
import { localeToFileMap } from "@modparks/core/i18n/locales";
import { projectDetailPage } from "@modparks/core/pages/public/projectDetail";
import { projectRecipesPage } from "@modparks/core/pages/public/projectRecipes";
import { ideaDetailPage } from "@modparks/core/pages/public/ideaDetail";
import { COMMENTS_PAGE_SIZE } from "@modparks/core/pages/public/ideaDetailParams";
import { versionDetailPage } from "@modparks/core/pages/public/versionDetail";
import { listDetailPage } from "@modparks/core/pages/public/listDetail";
import { profilePage } from "@modparks/core/pages/public/profilePage";
import { parseProfilePageQuery } from "@modparks/core/pages/public/profilePageQuery";
import type { ApiWorkerEnv } from "../env";
import { viewerOf } from "./pageViewer";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;
type DetailLoader = (db: Database, id: string, userId: string | null, locale: string, query: URLSearchParams, env: ApiWorkerEnv) => Promise<{ status: string }>;

/** 一度に読むコメントのスレッド数の上限（ページの「もっと見る」で増える） */
const MAX_COMMENT_THREADS = 500;

/**
 * HTML の無い詳細ページ（下書き・非公開・ビルド後の新規）の本文を返す。
 * 見てよい人だけに返す内容を含むため、共有キャッシュはしない。見せられないものは存在ごと 404 にする。
 */
const detailRoute = (load: DetailLoader) => async (c: Ctx) => {
  const locale = c.req.query("locale") ?? "";
  if (!Object.hasOwn(localeToFileMap, locale)) return c.json({ error: "Bad Request" }, 400);
  const { db, userId } = await viewerOf(c);
  const result = await load(db, c.req.param("id") ?? "", userId, locale, new URL(c.req.url).searchParams, c.env);
  if (result.status === "notFound") return c.json({ error: "Not Found" }, 404, { "Cache-Control": "private, no-store" });
  return c.json(result, 200, { "Cache-Control": "private, no-store" });
};

const PUBLIC_DETAILS: Record<string, DetailLoader> = {
  projects: (db, slug, userId, locale) => projectDetailPage(db, slug, locale, userId),
  recipes: (db, slug, userId, locale, _query, env) => projectRecipesPage(db, env.NEXT_PUBLIC_RECIPE_CDN_URL, slug, locale, userId),
  ideas: (db, id, userId, locale, query) => ideaDetailPage(db, id, userId, {
    locale, commentsLimit: Math.min(Math.max(Number(query.get("commentsLimit")) || COMMENTS_PAGE_SIZE, 1), MAX_COMMENT_THREADS),
  }),
  versions: (db, versionId, userId, _locale, query) => versionDetailPage(db, query.get("slug") ?? "", versionId, userId),
  lists: (db, id, userId, locale) => listDetailPage(db, id, userId, locale),
  // 本人には下書き・非公開も混ぜた一覧を返す
  profiles: (db, username, userId, locale, query) => profilePage(db, username, locale, parseProfilePageQuery(query), userId),
};

/** GET /api/app/public/{projects,recipes,versions,ideas,lists,profiles}/:id?locale= */
export function registerPublicPagesApi(app: Hono<Env>) {
  for (const [kind, load] of Object.entries(PUBLIC_DETAILS)) {
    app.get(`/api/app/public/${kind}/:id`, detailRoute(load));
    app.all(`/api/app/public/${kind}/:id`, (c: Context) => c.body(null, 405));
  }
}
