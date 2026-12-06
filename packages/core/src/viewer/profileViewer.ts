import { and, eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { developerSubscriptions, userFollows, users } from "@modparks/core/db/schema";
import { ANONYMOUS_PROFILE_VIEWER, type ProfileViewer } from "./types";

/** プロフィールの主（ユーザー ID）が無いか退会済みなら null（書き出した HTML をブラウザが隠す） */
export async function getProfileViewer(db: Database, profileUserId: string, userId: string | null): Promise<ProfileViewer | null> {
  const user = await db.select({ id: users.id, deletedAt: users.deletedAt }).from(users).where(eq(users.id, profileUserId)).get();
  if (!user || user.deletedAt) return null;
  if (!userId) return ANONYMOUS_PROFILE_VIEWER;
  if (userId === profileUserId) return { userId, isOwner: true, isFollowing: false, isSubscribed: false };

  const [follow, subscription] = await Promise.all([
    db.select({ id: userFollows.followingId }).from(userFollows).where(and(eq(userFollows.followerId, userId), eq(userFollows.followingId, profileUserId))).get(),
    db.select({ id: developerSubscriptions.developerId }).from(developerSubscriptions)
      .where(and(eq(developerSubscriptions.subscriberId, userId), eq(developerSubscriptions.developerId, profileUserId))).get(),
  ]);
  return { userId, isOwner: false, isFollowing: !!follow, isSubscribed: !!subscription };
}
