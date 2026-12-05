import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import type { ApiContext } from "@modparks/core/api/context";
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
import type { ApiWorkerEnv } from "../env";

type Env = { Bindings: ApiWorkerEnv };
type Handler = (ctx: ApiContext, request: Request, params: never) => Promise<Response>;

/** core のハンドラを Hono のルートへつなぐ。パスの :name は Next の [name] と同じ名前にしてある */
const serve = (handler: Handler) => (c: Context<Env>) =>
  handler({ db: getDb(c.env.DB), kv: c.env.SETTINGS_KV }, c.req.raw, c.req.param() as never);

/** 公開 API（/api/v1、/api/v2）のうち、このWorkerで処理するもの */
export function registerPublicApi(app: Hono<Env>) {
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
