import { and, eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { posts } from "@modparks/core/db/schema";

/**
 * コメントの増減・編集で idea の更新日時を進める。
 * idea のコメントは書き出した HTML に含まれ、古いかの判定（useLiveDetail）はこの値だけを見る。
 * 進めないと、追加・削除したコメントが次の再ビルドまで他の閲覧者に反映されない。
 * プロジェクトのコメントは表示のたびに API から取るため、対象にしない（渡しても何も変えない）。
 */
export async function touchIdea(db: Database, postId: string) {
  await db.update(posts).set({ updatedAt: new Date() }).where(and(eq(posts.id, postId), eq(posts.kind, "idea"))).run();
}
