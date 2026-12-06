import { CONTENT_TYPES } from "@modparks/core/data/projectTypes";
import type { GetProjectsParams } from "./projectQuery";

/**
 * プロジェクト一覧（/projects）の URL のクエリを、検索条件と画面の初期値に読み替える。
 * DB を読まないので、ブラウザ（検索バーの初期値）と API（検索の実行）の両方で使う。
 */
const list = (v: string | null) => (v ? v.split(",") : undefined);

const PROJECT_SORTS = ["downloads", "newest", "updated"] as const;

/** URL などから受け取った並び順を検証する。未知の値は既定の並び順（undefined）とする */
export const parseProjectSort = (raw: unknown): GetProjectsParams["sort"] => PROJECT_SORTS.find((s) => s === raw);

export function parseProjectListQuery(query: URLSearchParams) {
  const types = list(query.get("types"));
  const author = query.get("author") ?? undefined;
  const page = parseInt(query.get("page") ?? "") || 1;
  const limit = Math.min(Math.max(parseInt(query.get("limit") ?? "") || 20, 10), 80);
  const sort = parseProjectSort(query.get("sort"));
  const view = {
    q: query.get("q") ?? undefined, author, types: types ?? [], sort,
    loaders: list(query.get("loaders")) ?? [], mcVersions: list(query.get("mcVersions")) ?? [],
    tags: list(query.get("tags")) ?? [], licenses: list(query.get("licenses")) ?? [],
    searchMode: query.get("searchMode") === "AND" ? ("AND" as const) : ("OR" as const),
    includeDesc: query.get("includeDesc") !== "false", includeTags: query.get("includeTags") !== "false",
    includeAuthor: query.get("includeAuthor") !== "false", includeExtDl: query.get("includeExtDl") === "true",
  };
  const params: GetProjectsParams = {
    q: view.q, types: types ?? [...CONTENT_TYPES], sort, authorUsername: author !== "me" ? author : undefined,
    loaders: list(query.get("loaders")), mcVersions: list(query.get("mcVersions")), tags: list(query.get("tags")), licenses: list(query.get("licenses")),
    searchMode: view.searchMode, includeDesc: view.includeDesc, includeTags: view.includeTags,
    includeAuthor: view.includeAuthor, includeExtDl: view.includeExtDl, limit, offset: (page - 1) * limit,
  };
  return { view, params, page, limit };
}
