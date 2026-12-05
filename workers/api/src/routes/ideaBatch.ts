import type { Context, Hono } from "hono";
import { isAdminUser } from "@modparks/core/auth/roles";
import * as batch from "@modparks/core/ideas/batch";
import type { BatchVisibility } from "@modparks/core/projects/batch";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { serverErrorsFor } from "../serverErrors";
import { respond } from "../appContext";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * アイデア管理画面の一括操作（/api/app/ideas/batch/*）。以前は Server Action だった。
 * 管理者かどうかはトークン内のロールではなく DB で確かめる（降格が即座に効くように）。
 */

/** 入口なので、壊れた本文は 500 にせず空として扱う */
const readJson = (c: Ctx) => c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));

const stringList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

const VISIBILITIES: readonly unknown[] = ["public", "unlisted", "private", "draft"];
const OPERATIONS: readonly unknown[] = ["add", "remove", "set"];

/** 本人を確かめ、一括操作の依存と本文を返す。取れなければそのまま返せる応答 */
async function begin(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const viewer = { userId: auth.userId, isAdmin: await isAdminUser(auth.db, auth.userId) };
  return { deps: { db: auth.db, viewer, t: serverErrorsFor(c.req.raw) }, body: await readJson(c) };
}

async function postStatus(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;
  if (!VISIBILITIES.includes(s.body.status)) return c.json({ error: "invalid_body" }, 400);

  return respond(c, await batch.batchUpdateIdeaStatus(s.deps, stringList(s.body.ideaIds), s.body.status as BatchVisibility));
}

async function postResolution(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;

  return respond(c, await batch.batchUpdateIdeaResolution(s.deps, stringList(s.body.ideaIds), String(s.body.status) as batch.IdeaResolution));
}

async function postDelete(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;

  return respond(c, await batch.batchDeleteIdeas(s.deps, stringList(s.body.ideaIds)));
}

async function postMetadata(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;
  const b = s.body;
  if (!OPERATIONS.includes(b.operation)) return c.json({ error: "invalid_body" }, 400);

  const tg = (typeof b.targets === "object" && b.targets !== null ? b.targets : {}) as Record<string, unknown>;
  const targets = { mcVersions: tg.mcVersions === true, loaders: tg.loaders === true, tags: tg.tags === true };
  return respond(c, await batch.batchModifyIdeaMetadata(s.deps, stringList(b.ideaIds), {
    operation: b.operation as batch.MetadataOperation,
    mcVersions: stringList(b.mcVersions), loaders: stringList(b.loaders), tags: stringList(b.tags), targets,
  }));
}

/** 一括操作のルートを登録する */
export function registerIdeaBatchApi(app: Hono<Env>) {
  app.post("/api/app/ideas/batch/status", postStatus);
  app.post("/api/app/ideas/batch/resolution", postResolution);
  app.post("/api/app/ideas/batch/delete", postDelete);
  app.post("/api/app/ideas/batch/metadata", postMetadata);

  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["status", "resolution", "delete", "metadata"]) app.all(`/api/app/ideas/batch/${path}`, methodNotAllowed);
}
