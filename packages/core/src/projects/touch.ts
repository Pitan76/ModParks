import { eq, inArray } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { posts, versions } from "@modparks/core/db/schema";
import { chunkRows } from "@modparks/core/db/chunkRows";

/**
 * プロジェクトの更新日時を進める。
 * 書き出した HTML を最新の本文へ差し替えるか（useLiveDetail）と、再ビルドが要るか（rebuild/contentState.ts）は
 * この値だけで決まる。posts 以外の表（バージョン・依存・画像など）を変えて公開ページの内容が変わるときも必ず呼ぶ。
 */
export async function touchProjects(db: Database, projectIds: string[]) {
  const updatedAt = new Date();
  for (const ids of chunkRows(projectIds, 1)) {
    await db.update(posts).set({ updatedAt }).where(inArray(posts.id, ids)).run();
  }
}

/** バージョンだけが分かっている処理（ファイルの検査・審査）から呼ぶ */
export async function touchProjectOfVersion(db: Database, versionId: string) {
  const row = await db.select({ projectId: versions.projectId }).from(versions).where(eq(versions.id, versionId)).get();
  if (row) await touchProjects(db, [row.projectId]);
}
