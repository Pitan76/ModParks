import type * as batch from "@modparks/core/projects/batch";
import type { batchModifyProjectMcVersions as coreBatchMc } from "@modparks/core/projects/batchMcVersion";
import { sendAppAction } from "@/lib/http/appApi";

/**
 * プロジェクト管理画面の一括操作のブラウザ側。modparks-api の /api/app/projects/batch/* を呼ぶ。
 *
 * 以前の Server Action（lib/actions/projectBatch*.ts）と同じ名前・引数・戻り値にしてあり、
 * 画面側は import 先を変えるだけで済む。
 */
type Result<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;

export type { BatchProjectSettingsUpdates } from "@modparks/core/projects/batch";
export type { BatchMcVersionResult } from "@modparks/core/projects/batchMcVersion";

export const batchUpdateProjectStatus = (projectIds: string[], status: batch.BatchVisibility) =>
  sendAppAction<Result<typeof batch.batchUpdateProjectStatus>>("/api/app/projects/batch/status", "POST", { projectIds, status });

export const batchDeleteProjects = (projectIds: string[]) =>
  sendAppAction<Result<typeof batch.batchDeleteProjects>>("/api/app/projects/batch/delete", "POST", { projectIds });

export const batchUpdateProjectSettings = (projectIds: string[], updates: batch.BatchProjectSettingsUpdates) =>
  sendAppAction<Result<typeof batch.batchUpdateProjectSettings>>("/api/app/projects/batch/settings", "POST", { projectIds, updates });

export const batchModifyProjectMcVersions = (
  projectIds: string[],
  operation: "add" | "remove" | "set",
  mcVersions: string[],
  targetVersions: "all" | "latest",
  platforms: { modparks: boolean; modrinth: boolean },
  targetLoaders: string[] = [],
) => sendAppAction<Result<typeof coreBatchMc>>("/api/app/projects/batch/mc-versions", "POST", {
  projectIds, operation, mcVersions, targetVersions, platforms, targetLoaders,
});
