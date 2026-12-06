import { parseIdeaSort, parseIdeaStatuses } from "@modparks/core/data/ideaFilters";

const IDEAS_PER_PAGE = 20;
const list = (v: string | null) => (v ? v.split(",") : []);

/**
 * アイデア一覧（/ideas）の URL のクエリを、検索条件と画面の初期値に読み替える。
 * DB を読まないので、ブラウザ（検索バーの初期値）と API（検索の実行）の両方で使う。
 */
export function parseIdeaListQuery(query: URLSearchParams) {
  const page = Math.max(1, parseInt(query.get("page") ?? "") || 1);
  const limit = Math.min(Math.max(parseInt(query.get("limit") ?? "") || IDEAS_PER_PAGE, 10), 80);
  const view = {
    q: query.get("q") ?? undefined,
    statuses: parseIdeaStatuses(query.get("status") ?? undefined),
    sort: parseIdeaSort(query.get("sort") ?? undefined),
    author: query.get("author") ?? undefined,
    loaders: list(query.get("loaders")), mcVersions: list(query.get("mcVersions")), tags: list(query.get("tags")),
  };
  const hasFilters = !!view.q || view.statuses.length + view.loaders.length + view.mcVersions.length + view.tags.length > 0;
  return { view, page, limit, hasFilters };
}
