import type { ApiContext } from "../context";
import { userProfiles } from "@modparks/core/db/schema";
import { validateApiKey } from "@modparks/core/api-auth";
import { eq } from "drizzle-orm";

export async function put(ctx: ApiContext, request: Request) {
  const { db } = ctx;

  // APIキー検証
  const auth = await validateApiKey(db, request);
  if (!auth.valid || !auth.userId) {
    return Response.json({ error: auth.error || "Unauthorized" }, { status: 401 });
  }

  try {
    const { updateProfileSchema } = await import("@modparks/core/validations");
    const body = await request.json();
    
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Validation Error", details: parsed.error.flatten().fieldErrors }, { status: 400 });
    }
    
    const { displayName, bio } = parsed.data;

    const updates: Partial<typeof userProfiles.$inferInsert> = {};
    if (displayName !== undefined) updates.displayName = displayName;
    if (bio !== undefined) updates.bio = bio;

    if (Object.keys(updates).length === 0) {
      return Response.json({ error: "No valid fields to update" }, { status: 400 });
    }

    await db.update(userProfiles).set(updates).where(eq(userProfiles.userId, auth.userId));

    return Response.json({ success: true, updated: updates });
  } catch (error) {
    console.error("Profile API Error:", error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
