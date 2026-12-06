import { and, eq } from "drizzle-orm";
import { accounts, userProfiles, users } from "@modparks/core/db/schema";
import type { UserPageContext } from "./context";

/** プロフィール編集（/profile）の初期値。プロフィール行が無い（作成途中の）アカウントは null */
export async function profileEditPage({ db, userId }: UserPageContext) {
  const [user, github] = await Promise.all([
    db.select({
      displayName: userProfiles.displayName, bio: userProfiles.bio, avatarUrl: userProfiles.avatarUrl,
      username: userProfiles.username, image: users.image,
    }).from(users).innerJoin(userProfiles, eq(users.id, userProfiles.userId)).where(eq(users.id, userId)).get(),
    db.select({ provider: accounts.provider }).from(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.provider, "github"))).get(),
  ]);
  if (!user) return null;
  return {
    displayName: user.displayName ?? "",
    bio: user.bio ?? "",
    avatarUrl: user.avatarUrl ?? user.image ?? "",
    username: user.username ?? "",
    hasGitHub: !!github,
  };
}
