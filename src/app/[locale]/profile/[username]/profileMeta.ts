import { getDb, getD1 } from "@/lib/db";
import { users, userProfiles } from "@modparks/core/db/schema";
import { eq } from "drizzle-orm";

export async function getProfileMeta(username: string) {
  const d1 = await getD1();
  const db = getDb(d1);
  return db
    .select({
      username: userProfiles.username,
      displayName: userProfiles.displayName,
      bio: userProfiles.bio,
      avatarUrl: userProfiles.avatarUrl,
      deletedAt: users.deletedAt,
      deactivatedAt: users.deactivatedAt,
      suspendedAt: users.suspendedAt,
    })
    .from(users)
    .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(eq(userProfiles.username, username))
    .get();
}
