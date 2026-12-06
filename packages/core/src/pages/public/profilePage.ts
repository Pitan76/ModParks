import type { Database } from "@modparks/core/db/client";
import { resolveProfileUser, getProfileContent, type ProfileUser } from "./profileDetail";
import { PROFILE_IDEAS_PER_PAGE, type ProfilePageQuery } from "./profilePageQuery";

export type ProfileUnavailableReason = "accountDeleted" | "accountSuspended" | "accountDeactivated";

/** 退会・停止・無効化のどれかなら、その理由（画面の文言キー）を返す */
function unavailableReason(user: ProfileUser): ProfileUnavailableReason | null {
  if (user.deletedAt) return "accountDeleted";
  if (user.suspendedAt) return "accountSuspended";
  if (user.deactivatedAt) return "accountDeactivated";
  return null;
}

/**
 * 公開プロフィールの本文。閲覧者を読まない（本人用の未公開分はブラウザが owner-extras API から足す）。
 * ビルド時のページと、条件付き・ビルド後の新規ユーザーを出す API の両方が使う。
 */
export async function profilePage(db: Database, username: string, locale: string, query: ProfilePageQuery) {
  const resolved = await resolveProfileUser(db, username);
  if (!resolved) return { status: "notFound" as const };
  if ("redirectTo" in resolved) return { status: "redirect" as const, username: resolved.redirectTo };
  const { user } = resolved;
  const reason = unavailableReason(user);
  if (reason) return { status: "unavailable" as const, reason };

  const content = await getProfileContent(db, user, undefined, false, {
    limit: query.limit, offset: (query.page - 1) * query.limit, sort: query.sort, locale,
    ideasLimit: PROFILE_IDEAS_PER_PAGE, ideasOffset: (query.ideasPage - 1) * PROFILE_IDEAS_PER_PAGE,
  });
  return { status: "ok" as const, data: { user, content, query } };
}

export type ProfilePageResult = Awaited<ReturnType<typeof profilePage>>;
export type ProfilePageData = Extract<ProfilePageResult, { status: "ok" }>["data"];
