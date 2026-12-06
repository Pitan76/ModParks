import { getDb, getD1 } from "@/lib/db";
import { posts } from "@modparks/core/db/schema";
import { eq, and, or } from "drizzle-orm";

export async function getIdeaMeta(id: string) {
  const d1 = await getD1();
  const db = getDb(d1);
  return db
    .select({
      authorId: posts.authorId,
      title: posts.title,
      content: posts.body,
      contentFormat: posts.bodyFormat,
      visibility: posts.visibility,
    })
    .from(posts)
    .where(and(eq(posts.kind, "idea"), or(eq(posts.slug, id), eq(posts.previousSlug, id))))
    .get();
}
