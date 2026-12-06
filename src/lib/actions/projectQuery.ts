import { getDatabase } from "@/lib/db";
import * as core from "@modparks/core/queries/projectQuery";
import type { GetProjectsParams } from "@modparks/core/queries/projectQuery";

/**
 * 本体は core にある。まだサーバーで描いている公開ページのために、DB の取得だけを補う。
 * 公開ページを書き出しへ移したら削除する。
 */
export const getProjects = async (params: GetProjectsParams) => core.getProjects(await getDatabase(), params);
export const getProjectCount = async (params: GetProjectsParams) => core.getProjectCount(await getDatabase(), params);
export const getProjectsWithCount = async (params: GetProjectsParams) => core.getProjectsWithCount(await getDatabase(), params);
export const getProjectBySlug = async (slug: string) => core.getProjectBySlug(await getDatabase(), slug);
export const getUserProjectStats = async (authorId: string) => core.getUserProjectStats(await getDatabase(), authorId);
export const getProjectsByIds = async (ids: string[], locale?: string) => core.getProjectsByIds(await getDatabase(), ids, locale);
