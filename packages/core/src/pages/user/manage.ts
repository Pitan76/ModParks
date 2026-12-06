import { getProjectCount, getProjects } from "@modparks/core/queries/projectQuery";
import { countIdeaPosts, listIdeaPosts } from "@modparks/core/queries/postList";
import { selectPlatforms, selectTags } from "@modparks/core/queries/masterData";
import type { UserPageContext } from "./context";

/** 自分のプロジェクト・アイデアの一括操作画面 */

const MANAGE_PER_PAGE = 50;

function pageWindow(query: URLSearchParams) {
  const page = Math.max(1, parseInt(query.get("page") ?? "") || 1);
  const limit = Math.min(Math.max(parseInt(query.get("limit") ?? "") || MANAGE_PER_PAGE, 10), 200);
  return { page, limit, offset: (page - 1) * limit };
}

export async function manageProjectsPage({ db, userId, query }: UserPageContext) {
  const { page, limit, offset } = pageWindow(query);
  const [projects, totalCount, availablePlatforms] = await Promise.all([
    getProjects(db, { authorId: userId, limit, offset }),
    getProjectCount(db, { authorId: userId }),
    selectPlatforms(db),
  ]);
  return { projects, totalCount, availablePlatforms, page, limit };
}

/** 非公開・下書きも自分のものは出す */
export async function manageIdeasPage({ db, userId, query }: UserPageContext) {
  const { page, limit, offset } = pageWindow(query);
  const filter = { viewerId: userId, authorId: userId, includeHidden: true };
  const [ideas, totalCount, availableTags, availablePlatforms] = await Promise.all([
    listIdeaPosts(db, { ...filter, limit, offset }),
    countIdeaPosts(db, filter),
    selectTags(db),
    selectPlatforms(db),
  ]);
  return { ideas, totalCount, availableTags, availablePlatforms, page, limit };
}
