import type { Database } from "@modparks/core/db/client";
import { countIdeaPosts, listIdeaPosts, toIdeaCardData } from "./postList";
import { parseIdeaListQuery } from "./ideaListParams";

/**
 * アイデア一覧の 1 ページ分。author=me はログイン中の本人のときだけ効く。
 * 閲覧者を渡すと、本人の非公開のものも含めて数える（以前のページと同じ扱い）。
 */
export async function listIdeaCards(db: Database, query: URLSearchParams, viewerId: string | null) {
  const { view, page, limit } = parseIdeaListQuery(query);
  const authorId = view.author === "me" && viewerId ? viewerId : undefined;
  const filters = { viewerId, authorId, q: view.q, statuses: view.statuses, loaders: view.loaders, mcVersions: view.mcVersions, tags: view.tags };
  const [rows, totalCount] = await Promise.all([
    listIdeaPosts(db, { ...filters, sort: view.sort, limit, offset: (page - 1) * limit }),
    countIdeaPosts(db, filters),
  ]);
  return { ideas: rows.map(toIdeaCardData), totalCount, page, limit };
}

export type IdeaListPage = Awaited<ReturnType<typeof listIdeaCards>>;
