import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import type { ApiContext, AuthedApiContext } from "@modparks/core/api/context";
import { isAdminUser } from "@modparks/core/auth/roles";
import * as v1ProjectComments from "@modparks/core/api/v1/projectComments";
import * as v1ProjectComment from "@modparks/core/api/v1/projectComment";
import * as v1UserFollow from "@modparks/core/api/v1/userFollow";
import * as v1CollectionFollow from "@modparks/core/api/v1/collectionFollow";
import * as v1Collection from "@modparks/core/api/v1/collection";
import * as v2ProjectComments from "@modparks/core/api/v2/projectComments";
import * as v2IdeaComments from "@modparks/core/api/v2/ideaComments";
import * as v1Login from "@modparks/core/api/v1/login";
import * as v1ProjectImport from "@modparks/core/api/v1/projectImport";
import * as v1Ideas from "@modparks/core/api/v1/ideas";
import * as v1IdeaDetail from "@modparks/core/api/v1/ideaDetail";
import * as v1User from "@modparks/core/api/v1/user";
import * as v1Me from "@modparks/core/api/v1/me";
import * as v1Profile from "@modparks/core/api/v1/profile";
import * as v1Projects from "@modparks/core/api/v1/projects";
import * as v1ProjectDetail from "@modparks/core/api/v1/projectDetail";
import * as v2Ideas from "@modparks/core/api/v2/ideas";
import * as v2IdeaDetail from "@modparks/core/api/v2/ideaDetail";
import * as v2ProjectDetail from "@modparks/core/api/v2/projectDetail";
import * as v2RecipeNamespaces from "@modparks/core/api/v2/recipeNamespaces";
import * as v2ProjectVersions from "@modparks/core/api/v2/projectVersions";
import { createJarClient } from "@modparks/core/jar/client";
import type { ApiWorkerEnv } from "../env";
import { readSession } from "../session";
import { userNotifyContextFor } from "../appContext";
import { versionScanContext } from "./versions";

type Env = { Bindings: ApiWorkerEnv };
type Handler = (ctx: ApiContext, request: Request, params: never) => Promise<Response>;

/** core のハンドラを Hono のルートへつなぐ。パスの :name は Next の [name] と同じ名前にしてある */
const serve = (handler: Handler) => (c: Context<Env>) =>
  handler({ db: getDb(c.env.DB), kv: c.env.SETTINGS_KV }, c.req.raw, c.req.param() as never);

type AuthedHandler = (ctx: AuthedApiContext, request: Request, params: never) => Promise<Response>;

/**
 * ログインや通知を伴うハンドラへつなぐ。
 *
 * 管理者かどうかはトークン内のロールではなく DB で確かめる。トークンのロールは
 * 発行時点の値で、降格しても再ログインまで残るため。
 */
function authedContext(c: Context<Env>): AuthedApiContext {
  const db = getDb(c.env.DB);
  const secret = c.env.AUTH_SECRET;
  const readSessionUser = async () => {
    const session = secret ? await readSession(db, c.req.raw, secret) : null;
    if (!session) return null;

    return { userId: session.userId, isAdmin: await isAdminUser(db, session.userId) };
  };

  return { db, kv: c.env.SETTINGS_KV, readSession: readSessionUser, notify: async () => userNotifyContextFor(c, db) };
}

const serveAuthed = (handler: AuthedHandler) => (c: Context<Env>) => handler(authedContext(c), c.req.raw, c.req.param() as never);

/** API キーでのバージョン登録。R2 への保存・レシピ抽出・検査の部品を揃える */
function versionApiContext(c: Context<Env>): v2ProjectVersions.VersionApiContext {
  const db = getDb(c.env.DB);
  return {
    db,
    kv: c.env.SETTINGS_KV,
    upload: {
      bucket: c.env.modparks_storage,
      r2PublicUrl: c.env.R2_PUBLIC_URL,
      jar: createJarClient(async () => c.env.JAR),
      recipeCdn: { url: c.env.NEXT_PUBLIC_RECIPE_CDN_URL, useApi: c.env.USE_RECIPE_CDN_API === "true" },
    },
    scan: versionScanContext(c, db),
    // 検査は jar Worker の往復で遅いので応答を待たせない。預けないと応答後に打ち切られうる
    defer: (task) => c.executionCtx.waitUntil(task()),
  };
}

const serveVersionUpload = (c: Context<Env>) => v2ProjectVersions.post(versionApiContext(c), c.req.raw, { slug: c.req.param("slug")! });

/** 公開 API（/api/v1、/api/v2）のうち、このWorkerで処理するもの */
export function registerPublicApi(app: Hono<Env>) {
  // 固定パスは :slug より先に登録する（Hono は登録順に照合する。Next は固定パスが優先）
  app.get("/api/v1/projects/import", (c) =>
    v1ProjectImport.get({ ...authedContext(c), curseforgeApiKey: c.env.CURSEFORGE_FOR_STUDIOS_API_KEY }, c.req.raw));

  app.get("/api/v1/ideas", serve(v1Ideas.get));
  app.get("/api/v1/ideas/:id", serve(v1IdeaDetail.get));
  app.get("/api/v1/users/:username", serve(v1User.get));
  app.get("/api/v1/auth/me", serve(v1Me.get));
  app.put("/api/v1/profile", serve(v1Profile.put));
  app.get("/api/v1/projects", serve(v1Projects.get));
  app.post("/api/v1/projects", serve(v1Projects.post));
  app.get("/api/v1/projects/:slug", serve(v1ProjectDetail.get));
  app.patch("/api/v1/projects/:slug", serve(v1ProjectDetail.patch));
  app.get("/api/v2/ideas", serve(v2Ideas.get));
  app.get("/api/v2/ideas/:slug", serve(v2IdeaDetail.get));
  app.get("/api/v2/projects/:slug", serve(v2ProjectDetail.get));
  app.get("/api/v2/me/recipe-namespaces", serve(v2RecipeNamespaces.get));
  // v1 は v2 と同じ形（ApiVersion にリネーム対象のフィールドが無いため）
  for (const version of ["v1", "v2"]) {
    app.get(`/api/${version}/projects/:slug/versions`, serve(v2ProjectVersions.get));
    app.post(`/api/${version}/projects/:slug/versions`, serveVersionUpload);
  }

  app.get("/api/v1/projects/:slug/comments", serveAuthed(v1ProjectComments.get));
  app.post("/api/v1/projects/:slug/comments", serveAuthed(v1ProjectComments.post));
  app.patch("/api/v1/projects/:slug/comments/:commentId", serveAuthed(v1ProjectComment.patch));
  app.delete("/api/v1/projects/:slug/comments/:commentId", serveAuthed(v1ProjectComment.del));
  app.post("/api/v1/users/:username/follow", serveAuthed(v1UserFollow.post));
  app.delete("/api/v1/users/:username/follow", serveAuthed(v1UserFollow.del));
  app.post("/api/v1/collections/:id/follow", serveAuthed(v1CollectionFollow.post));
  app.delete("/api/v1/collections/:id/follow", serveAuthed(v1CollectionFollow.del));
  app.put("/api/v1/collections/:id", serveAuthed(v1Collection.put));
  app.delete("/api/v1/collections/:id", serveAuthed(v1Collection.del));
  app.get("/api/v2/projects/:slug/comments", serveAuthed(v2ProjectComments.get));
  app.post("/api/v2/projects/:slug/comments", serveAuthed(v2ProjectComments.post));
  app.get("/api/v2/ideas/:slug/comments", serveAuthed(v2IdeaComments.get));
  app.post("/api/v2/ideas/:slug/comments", serveAuthed(v2IdeaComments.post));

  // パスワード照合と TOTP はサイドカー(modparks-auth)で行う
  app.post("/api/v1/auth/login", (c) =>
    v1Login.post({ db: getDb(c.env.DB), kv: c.env.SETTINGS_KV, authWorker: c.env.AUTH }, c.req.raw));
}

/**
 * まだ移していない公開 API を本体へ回す。
 *
 * ルートパターンはワイルドカード（/api/v1/*、/api/v2/*）でしか書けないため、
 * 未移行のパスもこのWorkerへ届く。Service Binding で本体へそのまま渡し、
 * 応答（405 などを含む）も本体のものを返す。移行が済めばこの転送は不要になる。
 */
export function forwardToMain(c: Context<Env>): Promise<Response> {
  return c.env.MAIN.fetch(c.req.raw);
}
