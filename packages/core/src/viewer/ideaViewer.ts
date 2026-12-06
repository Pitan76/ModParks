import { and, eq, or } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { favorites, posts, userSettings } from "@modparks/core/db/schema";
import { isAdminUser } from "@modparks/core/auth/roles";
import { isListedVisibility } from "@modparks/core/pages/public/projectDetail";
import { ANONYMOUS_IDEA_VIEWER, type IdeaViewer } from "./types";

/**
 * アイデアは URL に slug か以前の slug を使うので、どちらでも引く。
 * 無いものと、管理できない閲覧者から見た下書き・非公開は null（書き出した HTML をブラウザが隠す）
 */
export async function getIdeaViewer(db: Database, idOrSlug: string, userId: string | null): Promise<IdeaViewer | null> {
  const idea = await db.select({ id: posts.id, authorId: posts.authorId, visibility: posts.visibility, updatedAt: posts.updatedAt }).from(posts)
    .where(and(eq(posts.kind, "idea"), or(eq(posts.id, idOrSlug), eq(posts.slug, idOrSlug), eq(posts.previousSlug, idOrSlug)))).get();
  if (!idea) return null;
  const listed = isListedVisibility(idea.visibility);
  const updatedAt = idea.updatedAt.getTime();
  if (!userId) return listed ? { ...ANONYMOUS_IDEA_VIEWER, updatedAt } : null;

  const [like, settings, isAdmin] = await Promise.all([
    db.select({ id: favorites.postId }).from(favorites).where(and(eq(favorites.postId, idea.id), eq(favorites.userId, userId))).get(),
    db.select({ format: userSettings.defaultCommentBodyFormat }).from(userSettings).where(eq(userSettings.userId, userId)).get(),
    isAdminUser(db, userId),
  ]);
  const canManage = idea.authorId === userId || isAdmin;
  if (!listed && !canManage) return null;
  return {
    userId, canManage, updatedAt,
    isLiked: !!like, defaultCommentBodyFormat: settings?.format ?? "markdown",
  };
}
