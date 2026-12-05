import type * as sources from "@modparks/core/import/sources";
import type { importProjects as coreImportProjects, ImportSource } from "@modparks/core/import/run";
import { sendAppAction } from "@/lib/http/appApi";

/**
 * 一括インポートのブラウザ側。modparks-api の /api/app/import/* を呼ぶ。
 * 以前の Server Action（lib/actions/import.ts）と同じ名前・引数・戻り値にしてある。
 */
export type { ImportedProject, FetchProjectsResult } from "@modparks/core/import/sources";

export const fetchModrinthProjects = () =>
  sendAppAction<sources.FetchProjectsResult>("/api/app/import/candidates/modrinth", "POST");

export const fetchCurseForgeProjects = () =>
  sendAppAction<sources.FetchProjectsResult>("/api/app/import/candidates/curseforge", "POST");

export const importProjects = (projects: sources.ImportedProject[], source: ImportSource, addExternalLink = true) =>
  sendAppAction<Awaited<ReturnType<typeof coreImportProjects>>>("/api/app/import", "POST", { projects, source, addExternalLink });
