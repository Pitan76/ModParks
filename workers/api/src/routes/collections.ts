import type { Context } from "hono";
import { listCollectionsWithProjectStatus, listUserCollections } from "@modparks/core/queries/collections";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { respond, userNotifyContextFor } from "../appContext";
import * as collections from "@modparks/core/collections/manage";

type Ctx = Context<{ Bindings: ApiWorkerEnv }>;

/**
 * GET /api/app/collections — 本人のコレクション一覧（非公開も含む）。
 *
 * ?projectId= を付けると、それぞれにそのプロジェクトが入っているかも返す。
 * 誰の一覧かはセッションだけで決め、クライアントから ID を受け取らない。
 * 以前の Server Action は userId / viewerId を引数で受け取っており、
 * 他人の ID を渡すと非公開コレクションを読めてしまっていた。
 */
export async function getMyCollections(c: Ctx): Promise<Response> {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const projectId = c.req.query("projectId");
  const data = projectId
    ? await listCollectionsWithProjectStatus(auth.db, auth.userId, projectId)
    : await listUserCollections(auth.db, auth.userId, auth.userId);

  return c.json(data, 200, { "Cache-Control": "private, no-store" });
}

/** 入口なので、壊れた本文は 500 にせず空として扱う */
const readJson = (c: Ctx) => c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));

const text = (value: unknown) => (typeof value === "string" ? value : "");
const nullableText = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);
const stringList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

/** 作成・編集の本文 { name, description, visibility } を確かめる。不正なら 400 の応答 */
async function readCollectionFields(c: Ctx) {
  const body = await readJson(c);
  if (!collections.isCollectionVisibility(body.visibility)) return c.json({ error: "invalid_visibility" }, 400);

  return { name: text(body.name), description: nullableText(body.description), visibility: body.visibility };
}

/** POST /api/app/collections */
export async function postCollection(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const fields = await readCollectionFields(c);
  if (fields instanceof Response) return fields;

  return respond(c, await collections.createCollection(auth.db, auth.userId, fields.name, fields.description, fields.visibility));
}

/** PATCH /api/app/collections/:id */
export async function patchCollection(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const fields = await readCollectionFields(c);
  if (fields instanceof Response) return fields;

  return respond(c, await collections.updateCollection(auth.db, auth.userId, c.req.param("id")!, fields.name, fields.description, fields.visibility));
}

/** DELETE /api/app/collections/:id */
export async function deleteCollection(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  return respond(c, await collections.deleteCollection(auth.db, auth.userId, c.req.param("id")!));
}

/** POST /api/app/collections/:id/items/toggle — 本文は { projectId } */
export async function postToggleItem(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { projectId } = await readJson(c);

  return respond(c, await collections.toggleProjectInCollection(userNotifyContextFor(c, auth.db), auth.userId, c.req.param("id")!, text(projectId)));
}

/** POST /api/app/collections/:id/items — 本文は { projectIds }。既にあるものは残す */
export async function postItems(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const { projectIds } = await readJson(c);

  return respond(c, await collections.addProjectsToCollection(userNotifyContextFor(c, auth.db), auth.userId, c.req.param("id")!, stringList(projectIds)));
}
