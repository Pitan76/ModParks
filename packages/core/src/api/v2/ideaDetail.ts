import type { ApiContext } from "../context";
import { resolveViewer } from "@modparks/core/api-auth";
import { findIdeaPostBySlug } from "@modparks/core/queries/post";
import { listIdeaPosts } from "@modparks/core/queries/postList";
import { toApiIdea } from "@modparks/core/api/toApi";
import { canViewPost } from "@modparks/core/auth/postAccess";
import type { ApiIdea, ApiIdeaPrivate } from "@modparks/core/types/api";
import { withPublicCache } from "@modparks/core/http/cache";

export async function get(ctx: ApiContext, request: Request, params: { slug: string }) {
  const { db } = ctx;
  const { slug } = params;

  const ideaStub = await findIdeaPostBySlug(db, slug);
  if (!ideaStub) {
    return Response.json({ error: "Idea not found" }, { status: 404 });
  }

  const viewer = await resolveViewer(db, request);
  if (!canViewPost(ideaStub, viewer)) {
    return Response.json({ error: "Idea not found" }, { status: 404 });
  }

  const [idea] = await listIdeaPosts(db, { viewerId: viewer.userId, postIds: [ideaStub.id], includeHidden: true });
  if (!idea) {
    return Response.json({ error: "Idea not found" }, { status: 404 });
  }

  const data: ApiIdea | ApiIdeaPrivate = toApiIdea(idea, viewer);
  return withPublicCache(Response.json(data));
}
