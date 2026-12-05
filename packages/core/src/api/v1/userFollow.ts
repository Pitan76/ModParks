import type { AuthedApiContext } from "../context";
import { notifyToUser, resolveActor } from "../../notifications/dispatch";
import { userFollows, userProfiles } from "@modparks/core/db/schema";
import { eq, and } from "drizzle-orm";
import { recordDeletion, buildRecordKey } from "@modparks/core/backup/tombstone";

export async function post(ctx: AuthedApiContext, _request: Request, params: { username: string }) {
  try {
    const session = await ctx.readSession();
    if (!session?.userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { username } = params;
    const { db } = ctx;

    const targetProfile = await db.select().from(userProfiles).where(eq(userProfiles.username, username)).get();
    if (!targetProfile) return Response.json({ error: "User not found" }, { status: 404 });

    if (targetProfile.userId === session.userId) {
      return Response.json({ error: "Cannot follow yourself" }, { status: 400 });
    }

    const existing = await db.select().from(userFollows).where(and(eq(userFollows.followerId, session.userId), eq(userFollows.followingId, targetProfile.userId))).get();
    if (existing) return Response.json({ success: true });

    await db.insert(userFollows).values({
      followerId: session.userId,
      followingId: targetProfile.userId,
    }).run();

        await notifyToUser(await ctx.notify(), targetProfile.userId, session.userId, "follow", {
      ...(await resolveActor(db, session.userId)),
    });

    return Response.json({ success: true });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function del(ctx: AuthedApiContext, _request: Request, params: { username: string }) {
  try {
    const session = await ctx.readSession();
    if (!session?.userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { username } = params;
    const { db } = ctx;

    const targetProfile = await db.select().from(userProfiles).where(eq(userProfiles.username, username)).get();
    if (!targetProfile) return Response.json({ error: "User not found" }, { status: 404 });

    await db.delete(userFollows).where(and(eq(userFollows.followerId, session.userId), eq(userFollows.followingId, targetProfile.userId))).run();
    await recordDeletion(db, "user_follows", buildRecordKey(session.userId, targetProfile.userId));

    return Response.json({ success: true });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
