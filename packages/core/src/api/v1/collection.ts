import type { AuthedApiContext } from "../context";
import { collections } from "@modparks/core/db/schema";
import { eq } from "drizzle-orm";
import { recordDeletion } from "@modparks/core/backup/tombstone";

const COLLECTION_VISIBILITIES = ["public", "unlisted", "private"] as const;

export async function put(ctx: AuthedApiContext, request: Request, params: { id: string }) {
  try {
    const session = await ctx.readSession();
    if (!session?.userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { db } = ctx;
    const { id } = params;
    const body = await request.json();
    const { name, description, visibility, iconUrl } = body as {
      name: string;
      description: string;
      visibility?: string;
      iconUrl: string;
    };

    if (!name) {
      return Response.json({ error: "Name is required" }, { status: 400 });
    }
    const nextVisibility = COLLECTION_VISIBILITIES.find((v) => v === visibility);
    if (visibility !== undefined && !nextVisibility) {
      return Response.json({ error: "Invalid visibility" }, { status: 400 });
    }

    const targetCollection = await db.query.collections.findFirst({
      where: eq(collections.id, id),
    });

    if (!targetCollection) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    if (targetCollection.userId !== session.userId && !session.isAdmin) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    await db
      .update(collections)
      .set({
        name,
        description,
        visibility: nextVisibility,
        iconUrl,
        updatedAt: new Date(),
      })
      .where(eq(collections.id, id));

    return Response.json({ success: true });
  } catch (error) {
    console.error("Error updating collection:", error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function del(ctx: AuthedApiContext, _request: Request, params: { id: string }) {
  try {
    const session = await ctx.readSession();
    if (!session?.userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { db } = ctx;
    const { id } = params;

    const targetCollection = await db.query.collections.findFirst({
      where: eq(collections.id, id),
    });

    if (!targetCollection) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    if (targetCollection.userId !== session.userId && !session.isAdmin) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    await db.delete(collections).where(eq(collections.id, id));
    await recordDeletion(db, "collections", id);

    return Response.json({ success: true });
  } catch (error) {
    console.error("Error deleting collection:", error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
