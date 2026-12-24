import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { posts, ideas, ideaTags } from "@modparks/core/db/schema";
import { recordDeletion } from "@modparks/core/backup/tombstone";
import type { ActionResult } from "@modparks/core/actionResult";
import type { ServerErrorTranslator } from "@modparks/core/i18n/serverErrors";
import type { BatchViewer, BatchVisibility } from "@modparks/core/projects/batch";

/**
 * アイデア管理画面の一括操作（公開範囲・実現ステータス・削除・メタデータ）。戻り値は移設前の Server Action と同じ。
 */
export type IdeaResolution = "open" | "in_progress" | "fulfilled";
export type MetadataOperation = "add" | "remove" | "set";
export type MetadataTargets = { mcVersions: boolean; loaders: boolean; tags: boolean };

export const IDEA_RESOLUTIONS: readonly string[] = ["open", "in_progress", "fulfilled"];

type BatchDeps = { db: Database; viewer: BatchViewer; t: ServerErrorTranslator };
type BatchResult = ActionResult<{ successCount: number }>;

/**
 * 操作できるアイデアの ID だけを抜き出す。管理者は指定された全件、それ以外は自分が作者のものだけ。
 * 条件は 1 つの and にまとめる。where を重ねると前の条件が置き換わり、指定外の自分の投稿まで対象になるため。
 */
async function manageableIds({ db, viewer }: BatchDeps, ideaIds: string[]): Promise<string[]> {
  const scope = and(eq(posts.kind, "idea"), inArray(posts.id, ideaIds), viewer.isAdmin ? undefined : eq(posts.authorId, viewer.userId));
  const rows = await db.select({ id: posts.id }).from(posts).innerJoin(ideas, eq(posts.id, ideas.id)).where(scope).all();
  return rows.map((r: { id: string }) => r.id);
}

/** 選択なし・権限なしの判定をまとめる。対象が決まれば ID を、断るなら結果を返す */
async function resolveTargets(deps: BatchDeps, ideaIds: string[]): Promise<string[] | BatchResult> {
  if (ideaIds.length === 0) return { error: deps.t("version.batch.noSelection") };
  const ids = await manageableIds(deps, ideaIds);
  return ids.length === 0 ? { error: deps.t("common.forbidden") } : ids;
}

const done = (ids: string[]): BatchResult => ({ success: true, data: { successCount: ids.length } });

export async function batchUpdateIdeaStatus(deps: BatchDeps, ideaIds: string[], status: BatchVisibility): Promise<BatchResult> {
  const ids = await resolveTargets(deps, ideaIds);
  if (!Array.isArray(ids)) return ids;

  // 下書きから出るものは、その時点を作成日時に付け直す
  if (status !== "draft") await deps.db.update(posts).set({ createdAt: new Date() }).where(and(inArray(posts.id, ids), eq(posts.visibility, "draft"))).run();
  await deps.db.update(posts).set({ visibility: status, updatedAt: new Date() }).where(inArray(posts.id, ids)).run();
  return done(ids);
}

export async function batchUpdateIdeaResolution(deps: BatchDeps, ideaIds: string[], status: IdeaResolution): Promise<BatchResult> {
  if (!IDEA_RESOLUTIONS.includes(status)) return { error: deps.t("idea.invalidStatus") };
  const ids = await resolveTargets(deps, ideaIds);
  if (!Array.isArray(ids)) return ids;

  await deps.db.batch([
    deps.db.update(ideas).set({ status }).where(inArray(ideas.id, ids)),
    deps.db.update(posts).set({ updatedAt: new Date() }).where(inArray(posts.id, ids)),
  ]);
  return done(ids);
}

export async function batchDeleteIdeas(deps: BatchDeps, ideaIds: string[]): Promise<BatchResult> {
  const ids = await resolveTargets(deps, ideaIds);
  if (!Array.isArray(ids)) return ids;

  // posts を削除すると ideas は cascade で消える
  await deps.db.delete(posts).where(inArray(posts.id, ids)).run();
  await recordDeletion(deps.db, "posts", ids);
  return done(ids);
}

function computeNextArray(currentJson: string | null, operation: MetadataOperation, items: string[]): string[] {
  let current: string[] = [];
  try {
    if (currentJson) current = JSON.parse(currentJson) as string[];
  } catch {
    // 壊れた値は空として扱い、この操作の結果で上書きする
  }
  if (operation === "add") return [...new Set([...current, ...items])];
  if (operation === "remove") return current.filter((x) => !items.includes(x));
  return [...items];
}

async function applyIdeaTags(db: Database, ideaId: string, operation: MetadataOperation, tags: string[]) {
  if (operation === "set") {
    await db.delete(ideaTags).where(eq(ideaTags.ideaId, ideaId)).run();
    if (tags.length > 0) await db.insert(ideaTags).values(tags.map((tag) => ({ ideaId, tag }))).run();
    return;
  }
  if (operation === "remove") {
    if (tags.length > 0) await db.delete(ideaTags).where(and(eq(ideaTags.ideaId, ideaId), inArray(ideaTags.tag, tags))).run();
    return;
  }
  const existing = await db.select({ tag: ideaTags.tag }).from(ideaTags).where(eq(ideaTags.ideaId, ideaId)).all();
  const existingSet = new Set(existing.map((e: { tag: string }) => e.tag));
  const toAdd = tags.filter((t) => !existingSet.has(t));
  if (toAdd.length > 0) await db.insert(ideaTags).values(toAdd.map((tag) => ({ ideaId, tag }))).run();
}

type MetadataChange = { operation: MetadataOperation; mcVersions: string[]; loaders: string[]; tags: string[]; targets: MetadataTargets };

async function modifyOne(db: Database, id: string, change: MetadataChange) {
  const idea = await db.select().from(ideas).where(eq(ideas.id, id)).get();
  if (!idea) return;

  const setClause: { mcVersions?: string | null; loaders?: string | null } = {};
  if (change.targets.mcVersions) {
    const next = computeNextArray(idea.mcVersions, change.operation, change.mcVersions);
    setClause.mcVersions = next.length > 0 ? JSON.stringify(next) : null;
  }
  if (change.targets.loaders) {
    const next = computeNextArray(idea.loaders, change.operation, change.loaders);
    setClause.loaders = next.length > 0 ? JSON.stringify(next) : null;
  }
  if (Object.keys(setClause).length > 0) await db.update(ideas).set(setClause).where(eq(ideas.id, id)).run();
  if (change.targets.tags) await applyIdeaTags(db, id, change.operation, change.tags);
  await db.update(posts).set({ updatedAt: new Date() }).where(eq(posts.id, id)).run();
}

/** MC バージョン・ローダー・タグを一括で追加・削除・設定する */
export async function batchModifyIdeaMetadata(deps: BatchDeps, ideaIds: string[], change: MetadataChange): Promise<BatchResult> {
  const ids = await resolveTargets(deps, ideaIds);
  if (!Array.isArray(ids)) return ids;

  for (const id of ids) await modifyOne(deps.db, id, change);
  return done(ids);
}
