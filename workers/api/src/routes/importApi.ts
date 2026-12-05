import type { Context, Hono } from "hono";
import type { Database } from "@modparks/core/db/client";
import * as sources from "@modparks/core/import/sources";
import { importProjects } from "@modparks/core/import/run";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { serverErrorsFor } from "../serverErrors";
import { respond } from "../appContext";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * 一括インポート（/api/app/import/*）。以前は Server Action だった。
 * 候補の取得は外部 API の失敗を結果（422）として返すため、GET ではなく POST にしている。
 */

const importDeps = (c: Ctx, db: Database): sources.ImportDeps => ({
  db,
  t: serverErrorsFor(c.req.raw),
  curseforgeApiKey: c.env.CURSEFORGE_FOR_STUDIOS_API_KEY ?? "",
});

async function postCandidates(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const deps = importDeps(c, auth.db);
  const source = c.req.param("source");
  if (source === "modrinth") return respond(c, await sources.fetchModrinthProjects(deps, auth.userId));
  if (source === "curseforge") return respond(c, await sources.fetchCurseForgeProjects(deps, auth.userId));

  return c.json({ error: "Not Found" }, 404);
}

/** POST /api/app/import — 本文は { projects, source, addExternalLink } */
async function postImport(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const body = await c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));
  const list = Array.isArray(body.projects) ? body.projects : null;
  const source = body.source;
  if (!list || !list.every(sources.isImportedProject) || (source !== "modrinth" && source !== "curseforge")) {
    return c.json({ error: "invalid_body" }, 400);
  }

  return respond(c, await importProjects(importDeps(c, auth.db), auth.userId, list, source, body.addExternalLink !== false));
}

export function registerImportApi(app: Hono<Env>) {
  app.post("/api/app/import/candidates/:source", postCandidates);
  app.post("/api/app/import", postImport);

  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["/api/app/import/candidates/:source", "/api/app/import"]) app.all(path, methodNotAllowed);
}
