/** アイデア欄の 1 回の表示件数（「もっと見る」で次の分を読む） */
export const PROFILE_IDEAS_PER_PAGE = 20;

/** プロフィールの一覧の表示条件。URL のクエリ（page・limit・sort・ideasPage）から読む */
export type ProfilePageQuery = { page: number; limit: number; sort: string; ideasPage: number };

/** 壊れた値でもページが出せるよう、範囲外は既定値へ倒す */
export function parseProfilePageQuery(query: URLSearchParams): ProfilePageQuery {
  return {
    page: Math.max(Number.parseInt(query.get("page") ?? "", 10) || 1, 1),
    limit: Math.min(Math.max(Number.parseInt(query.get("limit") ?? "", 10) || 20, 10), 80),
    sort: query.get("sort") || "updated",
    ideasPage: Math.max(Number.parseInt(query.get("ideasPage") ?? "", 10) || 1, 1),
  };
}

/** 条件なしの一覧か。ビルド時の HTML はこの条件で作るので、そのまま出してよい */
export const isDefaultProfileQuery = (q: ProfilePageQuery) => q.page === 1 && q.limit === 20 && q.sort === "updated" && q.ideasPage === 1;

/** 既定値と違う条件だけをクエリにする（URL と API の両方で使う） */
export function toProfileQueryString(q: ProfilePageQuery): string {
  const params = new URLSearchParams();
  if (q.page !== 1) params.set("page", String(q.page));
  if (q.limit !== 20) params.set("limit", String(q.limit));
  if (q.sort !== "updated") params.set("sort", q.sort);
  if (q.ideasPage !== 1) params.set("ideasPage", String(q.ideasPage));
  return params.toString();
}
