import type * as batch from "@modparks/core/ideas/batch";
import type { BatchVisibility } from "@modparks/core/projects/batch";
import { sendAppAction } from "@/lib/http/appApi";

/**
 * アイデア管理画面の一括操作のブラウザ側。modparks-api の /api/app/ideas/batch/* を呼ぶ。
 * 以前の Server Action（lib/actions/ideaBatch.ts）と同じ名前・戻り値にしてある。
 */
type Result = Awaited<ReturnType<typeof batch.batchDeleteIdeas>>;

export const batchUpdateIdeaStatus = (ideaIds: string[], status: BatchVisibility) =>
  sendAppAction<Result>("/api/app/ideas/batch/status", "POST", { ideaIds, status });

export const batchUpdateIdeaResolution = (ideaIds: string[], status: batch.IdeaResolution) =>
  sendAppAction<Result>("/api/app/ideas/batch/resolution", "POST", { ideaIds, status });

export const batchDeleteIdeas = (ideaIds: string[]) =>
  sendAppAction<Result>("/api/app/ideas/batch/delete", "POST", { ideaIds });

export const batchModifyIdeaMetadata = (
  ideaIds: string[],
  operation: batch.MetadataOperation,
  mcVersions: string[],
  loaders: string[],
  tags: string[],
  targets: batch.MetadataTargets,
) => sendAppAction<Result>("/api/app/ideas/batch/metadata", "POST", { ideaIds, operation, mcVersions, loaders, tags, targets });
