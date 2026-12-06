import { getDatabase } from "@/lib/db";
import { users, userProfiles } from "@modparks/core/db/schema";
import { eq } from "drizzle-orm";

export async function getProfileMeta(username: string) {
  const db = await getDatabase();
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
