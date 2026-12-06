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
 * プロフィールの本文。ビルド時は閲覧者なし（公開分だけ）で作る。
 * 本人が見たときは API が viewerId を渡し、下書き・非公開も一覧に混ぜた本人用の内容を返す。
 */
export async function profilePage(db: Database, username: string, locale: string, query: ProfilePageQuery, viewerId: string | null = null) {
  const resolved = await resolveProfileUser(db, username);
  if (!resolved) return { status: "notFound" as const };
  if ("redirectTo" in resolved) return { status: "redirect" as const, username: resolved.redirectTo };
  const { user } = resolved;
  const reason = unavailableReason(user);
  if (reason) return { status: "unavailable" as const, reason };

  const isOwner = viewerId === user.id;
  // viewerId はセッションで確かめた値だけが渡る（本人用の一覧・非公開リストを返すため）
  const content = await getProfileContent(db, user, isOwner ? user.id : undefined, isOwner, {
    limit: query.limit, offset: (query.page - 1) * query.limit, sort: query.sort, locale,
    ideasLimit: PROFILE_IDEAS_PER_PAGE, ideasOffset: (query.ideasPage - 1) * PROFILE_IDEAS_PER_PAGE,
  });
  return { status: "ok" as const, data: { user, content, query, isOwner } };
}

export type ProfilePageResult = Awaited<ReturnType<typeof profilePage>>;
export type ProfilePageData = Extract<ProfilePageResult, { status: "ok" }>["data"];
