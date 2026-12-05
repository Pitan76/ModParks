import type { AuthedApiContext } from "../context";
import { notifyToUser, resolveActor } from "../../notifications/dispatch";
import { findIdeaPostBySlug } from "@modparks/core/queries/post";
import { listPostComments, countPostRootComments, createPostComment } from "@modparks/core/api/postComments";
import type { PaginatedResponse, ApiComment } from "@modparks/core/types/api";

export async function get(ctx: AuthedApiContext, request: Request, params: { slug: string }) {
  const { slug } = params;
  const { db } = ctx;

  const idea = await findIdeaPostBySlug(db, slug);
  if (!idea) return Response.json({ error: "Idea not found" }, { status: 404 });

  const { searchParams } = new URL(request.url);
  const limitParam = parseInt(searchParams.get("limit") || "");
  const limit = isNaN(limitParam) ? undefined : Math.min(Math.max(limitParam, 1), 100);
  const offsetParam = parseInt(searchParams.get("offset") || "0");
  const offset = isNaN(offsetParam) ? 0 : Math.max(0, offsetParam);

  const [data, count] = await Promise.all([
    listPostComments(db, idea.id, { limit, offset }),
    countPostRootComments(db, idea.id),
  ]);
  const response: PaginatedResponse<ApiComment> = { data, meta: { limit: limit ?? count, offset, count } };
  return Response.json(response);
}

export async function post(ctx: AuthedApiContext, request: Request, params: { slug: string }) {
  const session = await ctx.readSession();
  if (!session?.userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { slug } = params;
  const body = (await request.json()) as { content?: string; parentId?: string; contentFormat?: string };
  if (!body.content || typeof body.content !== "string" || body.content.trim().length === 0) {
    return Response.json({ error: "Content is required" }, { status: 400 });
  }
  const content = body.content;

  const { db } = ctx;
  const idea = await findIdeaPostBySlug(db, slug);
  if (!idea) return Response.json({ error: "Idea not found" }, { status: 404 });

  const { id, parentAuthorId } = await createPostComment(db, idea.id, session.userId, { ...body, content });

  const actor = await resolveActor(db, session.userId);
  const payload = { kind: "idea" as const, slug: idea.slug, title: idea.title, ...actor };
  if (parentAuthorId) {
    await notifyToUser(await ctx.notify(), parentAuthorId, session.userId, "comment_reply", payload);
  } else {
    await notifyToUser(await ctx.notify(), idea.authorId, session.userId, "comment", payload);
  }

  return Response.json({ success: true, id });
}
