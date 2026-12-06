import type { Database } from "@modparks/core/db/client";
import { favorites, posts, projects, users, userProfiles } from "@modparks/core/db/schema";
import { eq, desc, sql, getTableColumns } from "drizzle-orm";
import { mapProjectRow } from "@modparks/core/queries/projectRow";
import { translatedBodyPreview, translatedTitle } from "@modparks/core/queries/translatedColumns";

/**
 * 利用者がお気に入りに入れたプロジェクト（プロフィール・ダッシュボードの描画用）。
 * 以前は "use server" のファイルにあり、任意の userId で外から呼べたため、通常のモジュールへ移した。
 */
export async function getFavoriteProjects(db: Database, userId: string, locale?: string) {
  const { body, ...restPosts } = getTableColumns(posts);

  // favorites には Idea も含まれるため、projects との inner join で Project だけに絞る
  const rows = await db
    .select({
      project: {
        ...restPosts,
        ...getTableColumns(projects),
        title: translatedTitle(locale),
        body: translatedBodyPreview(locale),
        tagsJson: sql<string>`(SELECT json_group_array(tag) FROM project_tags WHERE project_id = posts.id)`
      },
      author: {
        username: userProfiles.username,
        displayName: userProfiles.displayName,
        avatarUrl: userProfiles.avatarUrl,
      },
      favoritedAt: favorites.createdAt
    })
    .from(favorites)
    .innerJoin(posts, eq(favorites.postId, posts.id))
    .innerJoin(projects, eq(projects.id, posts.id))
    .leftJoin(users, eq(posts.authorId, users.id))
    .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(eq(favorites.userId, userId))
    .orderBy(desc(favorites.createdAt))
    .all();

  return rows.map((row) => ({ ...mapProjectRow(row), favoritedAt: row.favoritedAt }));
}
