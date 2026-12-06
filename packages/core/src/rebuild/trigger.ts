import type { Database } from "@modparks/core/db/client";
import { readContentState, type ContentState } from "./contentState";

/** 前回ビルドを起動したときの値。KV に置く */
export const REBUILD_STATE_KEY = "rebuild:state";

/** GitHub Actions のワークフロー（.github/workflows/rebuild-content.yml）が受ける種別 */
export const REBUILD_EVENT = "content-rebuild";

export type RebuildContext = {
  db: Database;
  kv: KVNamespace;
  /** "owner/repo" */
  repo: string;
  /** contents:write を持つトークン。repository_dispatch に要る */
  token: string;
};

export type RebuildDecision = "paths" | "edits" | null;

/**
 * 起動するかを決める。パスの増減は毎回、本文の更新は includeEdits のときだけ見る。
 * 本文の更新は HTML がやや古くても困らないため、間隔を空けてまとめる。
 */
export function decideRebuild(prev: ContentState | null, next: ContentState, includeEdits: boolean): RebuildDecision {
  if (!prev || prev.paths !== next.paths) return "paths";
  if (includeEdits && prev.edits !== next.edits) return "edits";
  return null;
}

async function dispatchRebuild(ctx: RebuildContext, reason: string) {
  const res = await fetch(`https://api.github.com/repos/${ctx.repo}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ctx.token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "modparks-api",
    },
    body: JSON.stringify({ event_type: REBUILD_EVENT, client_payload: { reason } }),
  });
  if (!res.ok) throw new Error(`repository_dispatch failed: ${res.status} ${await res.text()}`);
}

/**
 * D1 の状態が前回の起動時から変わっていれば、内容更新のビルドを起動する。
 * 値は起動に成功してから保存する。起動に失敗したときは次の確認で再び起動を試みる。
 */
export async function checkRebuild(ctx: RebuildContext, includeEdits: boolean) {
  const prev = await ctx.kv.get<ContentState>(REBUILD_STATE_KEY, "json");
  const next = await readContentState(ctx.db);
  const decision = decideRebuild(prev, next, includeEdits);
  if (!decision) return { dispatched: false as const };

  await dispatchRebuild(ctx, decision);
  await ctx.kv.put(REBUILD_STATE_KEY, JSON.stringify(next));
  return { dispatched: true as const, reason: decision };
}
