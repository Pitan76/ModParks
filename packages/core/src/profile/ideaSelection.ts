import { sql } from "drizzle-orm";
import { comments, favorites, ideas, posts, userProfiles } from "@modparks/core/db/schema";

/** プロフィールのアイデア一覧の列（公開分の HTML と、本人用の未公開分の API で同じ形にする） */
export function ideaSelection() {
  return {
    id: posts.id,
    slug: posts.slug,
    title: posts.title,
    content: posts.body,
    status: ideas.status,
    createdAt: posts.createdAt,
    authorName: userProfiles.displayName,
    likesCount: sql<number>`(SELECT count(*) FROM ${favorites} WHERE ${favorites.postId} = ${posts.id})`,
    commentsCount: sql<number>`(SELECT count(*) FROM ${comments} WHERE ${comments.postId} = ${posts.id})`,
  };
}
