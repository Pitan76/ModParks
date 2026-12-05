import type { AuthedApiContext } from "../context";
import { notifyToUser, resolveActor } from "../../notifications/dispatch";
import { findProjectPostBySlug } from "@modparks/core/queries/post";
import { listPostComments, countPostRootComments, createPostComment } from "@modparks/core/api/postComments";

/**
 * v1 互換シム。
 *
 * v1 は { id, content, contentFormat, createdAt, parentId, authorId, authorName, authorAvatar }
 * というフラットな独自形式を返していた。v2 の ApiComment（author をネストする形）とは
 * 形が異なるため、ここで詰め替える。実装（コメントの取得・作成）は lib/api/postComments に一本化済み。
 * 詳細は docs-md/DESIGN.md の「15. 外部ツールへの影響」を参照。
 */
/**
 * limit/offset は親コメント(スレッド)単位でのページングに使う。
 * 未指定の場合は従来どおり全件返す（互換性維持）。件数は X-Comments-Total ヘッダで返す。
 */
export async function get(ctx: AuthedApiContext, request: Request, params: { slug: string }) {
  try {
    const { slug } = params;
    const { db } = ctx;

    const project = await findProjectPostBySlug(db, slug);
    if (!project) return Response.json({ error: "Project not found" }, { status: 404 });
    if (!project.commentsEnabled) return Response.json({ error: "Comments are disabled" }, { status: 403 });

    const { searchParams } = new URL(request.url);
    const limitParam = parseInt(searchParams.get("limit") || "");
    const limit = isNaN(limitParam) ? undefined : Math.min(Math.max(limitParam, 1), 100);
    const offsetParam = parseInt(searchParams.get("offset") || "0");
    const offset = isNaN(offsetParam) ? 0 : Math.max(0, offsetParam);

    const [apiComments, total] = await Promise.all([
      listPostComments(db, project.id, { limit, offset }),
      countPostRootComments(db, project.id),
    ]);
    const data = apiComments.map(c => ({
      id: c.id,
      content: c.content,
      contentFormat: c.contentFormat,
      createdAt: c.createdAt,
      parentId: c.parentId,
      authorName: c.author.displayName,
      authorAvatar: c.author.avatarUrl,
    }));

    return Response.json(data, { headers: { "X-Comments-Total": String(total) } });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function post(ctx: AuthedApiContext, request: Request, params: { slug: string }) {
  try {
    const session = await ctx.readSession();
    if (!session?.userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { slug } = params;
    const body = (await request.json()) as { content?: string; parentId?: string; contentFormat?: string };
    if (!body.content || typeof body.content !== "string" || body.content.trim().length === 0) {
      return Response.json({ error: "Content is required" }, { status: 400 });
    }
    const content = body.content;

    const { db } = ctx;
    const project = await findProjectPostBySlug(db, slug);
    if (!project) return Response.json({ error: "Project not found" }, { status: 404 });
    if (!project.commentsEnabled) return Response.json({ error: "Comments are disabled" }, { status: 403 });

    const { id: newCommentId, parentAuthorId } = await createPostComment(db, project.id, session.userId, { ...body, content });

    const actor = await resolveActor(db, session.userId);
    const payload = { kind: "project" as const, slug: project.slug, title: project.title, ...actor };
    if (parentAuthorId) {
      await notifyToUser(await ctx.notify(), parentAuthorId, session.userId, "comment_reply", payload);
    } else {
      await notifyToUser(await ctx.notify(), project.authorId, session.userId, "comment", payload);
    }

    return Response.json({ success: true, id: newCommentId });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
