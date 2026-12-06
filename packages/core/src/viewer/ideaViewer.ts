import { and, eq, or } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { favorites, posts, userSettings } from "@modparks/core/db/schema";
import { isAdminUser } from "@modparks/core/auth/roles";
import { ANONYMOUS_IDEA_VIEWER, type IdeaViewer } from "./types";

/** アイデアは URL に slug か以前の slug を使うので、どちらでも引く。無ければ null */
export async function getIdeaViewer(db: Database, idOrSlug: string, userId: string | null): Promise<IdeaViewer | null> {
  const idea = await db.select({ id: posts.id, authorId: posts.authorId }).from(posts)
    .where(and(eq(posts.kind, "idea"), or(eq(posts.id, idOrSlug), eq(posts.slug, idOrSlug), eq(posts.previousSlug, idOrSlug)))).get();
  if (!idea) return null;
  if (!userId) return ANONYMOUS_IDEA_VIEWER;

  const [like, settings, isAdmin] = await Promise.all([
    db.select({ id: favorites.postId }).from(favorites).where(and(eq(favorites.postId, idea.id), eq(favorites.userId, userId))).get(),
    db.select({ format: userSettings.defaultCommentBodyFormat }).from(userSettings).where(eq(userSettings.userId, userId)).get(),
    isAdminUser(db, userId),
  ]);
  return {
    userId, canManage: idea.authorId === userId || isAdmin,
    isLiked: !!like, defaultCommentBodyFormat: settings?.format ?? "markdown",
  };
}
