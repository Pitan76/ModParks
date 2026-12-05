import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { users, userProfiles, userFollows } from "@modparks/core/db/schema";

export type FollowListType = "followers" | "following";

export function isFollowListType(value: unknown): value is FollowListType {
  return value === "followers" || value === "following";
}

/**
 * プロフィールのフォロワー・フォロー中の一覧。公開情報なのでログインは要らない。
 * @returns 対象ユーザーが居なければ null
 */
export async function listFollows(db: Database, username: string, type: FollowListType) {
  const target = await db.select({ userId: userProfiles.userId }).from(userProfiles).where(eq(userProfiles.username, username)).get();
  if (!target) return null;

  // followers はこの人をフォローしている側、following はこの人がフォローしている側を引く
  const [joinColumn, whereColumn] = type === "followers"
    ? [userFollows.followerId, userFollows.followingId]
    : [userFollows.followingId, userFollows.followerId];

  return db
    .select({ id: users.id, username: userProfiles.username, displayName: userProfiles.displayName, avatarUrl: userProfiles.avatarUrl })
    .from(userFollows)
    .innerJoin(users, eq(joinColumn, users.id))
    .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(and(eq(whereColumn, target.userId), isNull(users.deletedAt)))
    .all();
}
