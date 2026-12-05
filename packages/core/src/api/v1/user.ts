import type { ApiContext } from "../context";
import { users, userProfiles } from "@modparks/core/db/schema";
import { eq } from "drizzle-orm";
import { ApiUser } from "@modparks/core/types/api-v1";

export async function get(ctx: ApiContext, _request: Request, params: { username: string }) {
  const { db } = ctx;



  const { username } = params;

  const [user] = await db
    .select({
      username: userProfiles.username,
      displayName: userProfiles.displayName,
      avatarUrl: userProfiles.avatarUrl,
      bio: userProfiles.bio,
      githubUsername: userProfiles.githubUsername,
    })
    .from(users)
    .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(eq(userProfiles.username, username))
    .limit(1);

  if (!user || !user.username) {
    return Response.json({ error: "User not found" }, { status: 404 });
  }

  const data: ApiUser = {
    username: user.username,
    displayName: user.displayName || null,
    avatarUrl: user.avatarUrl || null,
    bio: user.bio || null,
    githubUsername: user.githubUsername || null,
  };

  return Response.json({ data });
}
