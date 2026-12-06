import type { AuthedApiContext } from "../context";
import { comments, projectMembers } from "@modparks/core/db/schema";
import { eq, and } from "drizzle-orm";
import { recordDeletion } from "@modparks/core/backup/tombstone";
import { findProjectPostById } from "@modparks/core/queries/post";

/**
 * comments テーブルは Post 統合で共通化済みのため、v1/v2 でレスポンス形が変わらない。
 * このルートに限りシムを作らず、そのまま共通実装として使う。
 */

export async function patch(ctx: AuthedApiContext, request: Request, params: { slug: string, commentId: string }) {
  try {
    const session = await ctx.readSession();
    if (!session?.userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { commentId } = params;
    const body = (await request.json()) as Record<string, unknown> | null;
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    const contentFormat = typeof body?.contentFormat === "string" ? body.contentFormat.trim() : "";

    if (!content) {
      return Response.json({ error: "Content is required" }, { status: 400 });
    }
    if (content.length > 2000) {
      return Response.json({ error: "Content is too long" }, { status: 400 });
    }

    const { db } = ctx;
    const comment = await db.select().from(comments).where(eq(comments.id, commentId)).get();
    if (!comment) return Response.json({ error: "Comment not found" }, { status: 404 });

    // 編集は本文の書き換えであり、投稿者本人のみ許可（削除とは異なりモデレーション権限では編集しない）
    if (comment.authorId !== session.userId) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const updateObj: Partial<typeof comments.$inferInsert> = { content, updatedAt: new Date() };
    if (contentFormat) {
      updateObj.contentFormat = (["markdown", "plaintext", "pukiwiki"] as const).find((f) => f === contentFormat) ?? "markdown";
    }

    await db.update(comments)
      .set(updateObj)
      .where(eq(comments.id, commentId))
      .run();

    return Response.json({ success: true });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function del(ctx: AuthedApiContext, _request: Request, params: { slug: string, commentId: string }) {
  try {
    const session = await ctx.readSession();
    if (!session?.userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { commentId } = params;
    const { db } = ctx;

    const comment = await db.select().from(comments).where(eq(comments.id, commentId)).get();
    if (!comment) return Response.json({ error: "Comment not found" }, { status: 404 });

    // comment.postId は Project にも Idea にも属しうるが、このルートは Project 専用なので
    // findProjectPostById が null を返す場合（＝Idea のコメント）はここに来ない前提
    const project = await findProjectPostById(db, comment.postId);
    const isProjectOwner = project?.authorId === session.userId;
    const isProjectMember = !!(await db.select().from(projectMembers).where(and(eq(projectMembers.projectId, comment.postId), eq(projectMembers.userId, session.userId))).get());

    if (
      comment.authorId !== session.userId &&
      !isProjectOwner &&
      !isProjectMember &&
      !session.isAdmin
    ) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    await db.delete(comments).where(eq(comments.id, commentId)).run();
    await recordDeletion(db, "comments", commentId);

    return Response.json({ success: true });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
