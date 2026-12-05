import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { users, userProfiles, userSettings, collections, comments } from "@modparks/core/db/schema";
import { listProjectPosts, listIdeaPosts } from "@modparks/core/queries/postList";

/**
 * 本人のアカウントデータのエクスポート内容。本人のデータなので非公開・下書きも含めて全件を出す。
 * locale は出力ファイルの文言に使う本人の言語設定。
 */
export async function collectUserExport(db: Database, userId: string) {
  const user = await db.select().from(users).where(eq(users.id, userId)).get();
  const profile = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).get();
  const settings = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).get();

  const userProjects = await listProjectPosts(db, { authorId: userId, includeHidden: true, limit: 10000 });
  const userIdeas = await listIdeaPosts(db, { authorId: userId, includeHidden: true, limit: 10000 });
  const userCollections = await db.select().from(collections).where(eq(collections.userId, userId)).all();
  const userComments = await db.select({ id: comments.id }).from(comments).where(eq(comments.authorId, userId)).all();

  const data = {
    user: { id: user?.id, name: user?.name, email: user?.email, role: user?.role, createdAt: user?.createdAt },
    profile,
    settings,
    stats: {
      projectsCount: userProjects.length,
      ideasCount: userIdeas.length,
      collectionsCount: userCollections.length,
      commentsCount: userComments.length,
    },
    projects: userProjects.map((p) => ({
      id: p.id, slug: p.slug, name: p.title, description: p.body, type: p.type, status: p.visibility,
      downloads: p.downloads, totalDownloads: p.totalDownloads, externalDownloads: p.externalDownloads, createdAt: p.createdAt,
    })),
    ideas: userIdeas.map((i) => ({ id: i.id, title: i.title, status: i.status, createdAt: i.createdAt })),
    collections: userCollections.map((c) => ({ id: c.id, name: c.name, visibility: c.visibility, createdAt: c.createdAt })),
  };
  return { data, locale: settings?.locale ?? "ja" };
}
