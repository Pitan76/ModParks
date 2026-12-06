import type { Database } from "@modparks/core/db/client";
import { getProjectsWithCount } from "./projectQuery";
import { parseProjectListQuery } from "./projectListParams";
import { pickProjectCardFields } from "./projectCardFields";

/**
 * プロジェクト一覧の 1 ページ分。カードが読む列だけを返す。
 * author=me はログイン中の本人のときだけ効く（未ログインなら絞り込まない、以前のページと同じ扱い）。
 */
export async function listProjectCards(db: Database, query: URLSearchParams, viewerId: string | null, locale?: string) {
  const { params, page, limit } = parseProjectListQuery(query);
  const authorId = query.get("author") === "me" && viewerId ? viewerId : undefined;
  const { data, totalCount } = await getProjectsWithCount(db, { ...params, authorId, locale });
  return { projects: data.map(pickProjectCardFields), totalCount, page, limit };
}

export type ProjectListPage = Awaited<ReturnType<typeof listProjectCards>>;
