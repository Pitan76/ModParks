import type { Context, Hono } from "hono";
import { isAdminUser } from "@modparks/core/auth/roles";
import * as batch from "@modparks/core/projects/batch";
import { batchModifyProjectMcVersions } from "@modparks/core/projects/batchMcVersion";
import { createProject } from "@modparks/core/projects/create";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { serverErrorsFor } from "../serverErrors";
import { respond } from "../appContext";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * プロジェクト管理画面の一括操作（/api/app/projects/batch/*）。以前は Server Action だった。
 * 管理者かどうかはトークン内のロールではなく DB で確かめる（降格が即座に効くように）。
 */

/** 入口なので、壊れた本文は 500 にせず空として扱う */
const readJson = (c: Ctx) => c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));

const stringList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

const VISIBILITIES: readonly unknown[] = ["public", "unlisted", "private", "draft"];
const OPERATIONS: readonly unknown[] = ["add", "remove", "set"];

/** 本人を確かめ、一括操作の主体と本文を返す。取れなければそのまま返せる応答 */
async function begin(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;

  const viewer: batch.BatchViewer = { userId: auth.userId, isAdmin: await isAdminUser(auth.db, auth.userId) };
  return { db: auth.db, viewer, body: await readJson(c) };
}

async function postStatus(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;
  if (!VISIBILITIES.includes(s.body.status)) return c.json({ error: "invalid_body" }, 400);

  return respond(c, await batch.batchUpdateProjectStatus(s.db, s.viewer, stringList(s.body.projectIds), s.body.status as batch.BatchVisibility));
}

async function postDelete(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;

  return respond(c, await batch.batchDeleteProjects(s.db, s.viewer, stringList(s.body.projectIds)));
}

/** updates は既知の項目だけを型を確かめて拾う。未知の列を書き換えさせないため */
function readSettingsUpdates(raw: unknown): batch.BatchProjectSettingsUpdates {
  const u = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const bool = (v: unknown) => (typeof v === "boolean" ? v : undefined);
  return {
    license: typeof u.license === "string" ? u.license : undefined,
    discordWebhookUrl: typeof u.discordWebhookUrl === "string" || u.discordWebhookUrl === null ? u.discordWebhookUrl : undefined,
    aiGenerated: bool(u.aiGenerated),
    commentsEnabled: bool(u.commentsEnabled),
    recipesEnabled: bool(u.recipesEnabled),
  };
}

async function postSettings(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;

  return respond(c, await batch.batchUpdateProjectSettings(s.db, serverErrorsFor(c.req.raw), s.viewer, stringList(s.body.projectIds), readSettingsUpdates(s.body.updates)));
}

async function postMcVersions(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;
  const b = s.body;
  if (!OPERATIONS.includes(b.operation) || (b.targetVersions !== "all" && b.targetVersions !== "latest")) return c.json({ error: "invalid_body" }, 400);

  const p = (typeof b.platforms === "object" && b.platforms !== null ? b.platforms : {}) as Record<string, unknown>;
  const platforms = { modparks: p.modparks === true, modrinth: p.modrinth === true };
  return respond(c, await batchModifyProjectMcVersions(
    s.db, serverErrorsFor(c.req.raw), s.viewer, stringList(b.projectIds),
    b.operation as "add" | "remove" | "set", stringList(b.mcVersions), b.targetVersions, platforms, stringList(b.targetLoaders),
  ));
}

/**
 * POST /api/app/projects — 新規作成（multipart）。以前は Next の /api/projects。
 * 入力エラーは 400 で { error: 項目ごとのキー } を返す（画面がそのまま項目に出す）。
 */
async function postProject(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const form = await c.req.formData().catch(() => new FormData());

  const result = await createProject(auth.db, auth.userId, form);
  if (!result.ok) return c.json({ error: result.error }, 400);
  return c.json({ success: true, slug: result.slug });
}

/** 一括操作のルートを登録する */
export function registerProjectBatchApi(app: Hono<Env>) {
  app.post("/api/app/projects", postProject);
  app.all("/api/app/projects", (c: Context) => c.body(null, 405));
  app.post("/api/app/projects/batch/status", postStatus);
  app.post("/api/app/projects/batch/delete", postDelete);
  app.post("/api/app/projects/batch/settings", postSettings);
  app.post("/api/app/projects/batch/mc-versions", postMcVersions);

  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["status", "delete", "settings", "mc-versions"]) app.all(`/api/app/projects/batch/${path}`, methodNotAllowed);
}
