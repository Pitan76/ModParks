import type { AuthedApiContext } from "../context";
import { collectionFollows, collections } from "@modparks/core/db/schema";
import { eq, and } from "drizzle-orm";
import { recordDeletion, buildRecordKey } from "@modparks/core/backup/tombstone";

export async function post(ctx: AuthedApiContext, _request: Request, params: { id: string }) {
  try {
    const session = await ctx.readSession();
    if (!session?.userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = params;
    const { db } = ctx;

    const collection = await db.select().from(collections).where(eq(collections.id, id)).get();
    if (!collection) return Response.json({ error: "Collection not found" }, { status: 404 });

    if (collection.userId === session.userId) {
      return Response.json({ error: "Cannot follow your own list" }, { status: 400 });
    }

    const existing = await db.select().from(collectionFollows).where(and(eq(collectionFollows.userId, session.userId), eq(collectionFollows.collectionId, id))).get();
    if (existing) return Response.json({ success: true });

    await db.insert(collectionFollows).values({
      userId: session.userId,
      collectionId: id,
    }).run();

    return Response.json({ success: true });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function del(ctx: AuthedApiContext, _request: Request, params: { id: string }) {
  try {
    const session = await ctx.readSession();
    if (!session?.userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = params;
    const { db } = ctx;

    await db.delete(collectionFollows).where(and(eq(collectionFollows.userId, session.userId), eq(collectionFollows.collectionId, id))).run();
    await recordDeletion(db, "collection_follows", buildRecordKey(session.userId, id));

    return Response.json({ success: true });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
