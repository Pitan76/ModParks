import type { ApiContext } from "../context";
import { posts, projects } from "@modparks/core/db/schema";
import { validateApiKey, resolveViewer } from "@modparks/core/api-auth";
import { eq, and } from "drizzle-orm";
import type { ApiProjectDetail } from "@modparks/core/types/api-v1";
import { findProjectPostBySlug } from "@modparks/core/queries/post";
import { listProjectPosts } from "@modparks/core/queries/postList";
import { getProjectDependencies, getProjectDependents } from "@modparks/core/queries/dependency";
import { canViewPost } from "@modparks/core/auth/postAccess";
import { isContentType } from "@modparks/core/data/projectTypes";
import { isAdminUser } from "@modparks/core/auth/roles";
import { withPublicCache } from "@modparks/core/http/cache";

/**
 * v1 互換シム。
 * v1 のフィールド名（name/description/status）はこの境界だけで v2 の形から詰め替える。
 * 詳細は docs-md/DESIGN.md の「15. 外部ツールへの影響」を参照。
 */
export async function get(ctx: ApiContext, request: Request, params: { slug: string }) {
  const { db } = ctx;
  const { slug } = params;

  const projectStub = await findProjectPostBySlug(db, slug);
  if (!projectStub) {
    return Response.json({ error: "Project not found" }, { status: 404 });
  }

  const viewer = await resolveViewer(db, request);
  if (!canViewPost(projectStub, viewer)) {
    return Response.json({ error: "Project not found" }, { status: 404 });
  }

  const [project] = await listProjectPosts(db, { viewerId: viewer.userId, postIds: [projectStub.id], includeHidden: true });
  if (!project) {
    return Response.json({ error: "Project not found" }, { status: 404 });
  }

  const [dependencies, dependents] = await Promise.all([
    getProjectDependencies(db, project.id),
    getProjectDependents(db, project.id),
  ]);

  const data: ApiProjectDetail = {
    id: project.id,
    slug: project.slug,
    name: project.title,
    description: project.body,
    iconUrl: project.iconUrl,
    type: project.type,
    license: project.license,
    downloads: {
      total: project.totalDownloads,
      native: project.downloads,
      ...(project.externalDownloads as Record<string, number>),
    },
    createdAt: project.createdAt ? new Date(project.createdAt).getTime() : 0,
    updatedAt: project.updatedAt ? new Date(project.updatedAt).getTime() : 0,
    author: {
      username: project.author.username || "unknown",
      displayName: project.author.displayName || null,
      avatarUrl: project.author.avatarUrl || null,
    },
    tags: project.tags,
    dependencies: dependencies.map(d => ({
      id: d.id,
      dependencyType: d.dependencyType,
      project: { id: d.project.id, slug: d.project.slug, name: d.project.title, iconUrl: d.project.iconUrl },
    })),
    dependents: dependents.map(d => ({
      id: d.id,
      dependencyType: d.dependencyType,
      project: { id: d.project.id, slug: d.project.slug, name: d.project.title, iconUrl: d.project.iconUrl },
    })),
  };

  return withPublicCache(Response.json(data));
}

export async function patch(ctx: ApiContext, request: Request, params: { slug: string }) {
  const { db } = ctx;

  const auth = await validateApiKey(db, request);
  if (!auth.valid || !auth.userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = params;

  const project = await findProjectPostBySlug(db, slug);
  if (!project) {
    return Response.json({ error: "Project not found" }, { status: 404 });
  }

  if (project.authorId !== auth.userId && !(await isAdminUser(db, auth.userId))) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) ?? {};
  } catch (e) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !body.slug)) {
    return Response.json({ error: "Invalid slug" }, { status: 400 });
  }
  if (body.type !== undefined && !isContentType(body.type)) {
    return Response.json({ error: "Invalid type" }, { status: 400 });
  }

  // 共通カラムは posts、Project 固有カラムは projects へ。書き込み先が分かれる。
  const postUpdates: Record<string, unknown> = { updatedAt: new Date() };
  if (body.name !== undefined) postUpdates.title = body.name;
  if (body.description !== undefined) postUpdates.body = body.description;
  if (typeof body.slug === "string") {
    const existing = await db.select({ id: posts.id }).from(posts).where(and(eq(posts.kind, "project"), eq(posts.slug, body.slug))).get();
    if (existing && existing.id !== project.id) {
      return Response.json({ error: "Slug is already taken" }, { status: 409 });
    }
    postUpdates.slug = body.slug;
    postUpdates.previousSlug = project.slug;
  }

  const projectUpdates: Record<string, unknown> = {};
  if (body.type !== undefined) projectUpdates.type = body.type;

  if (Object.keys(projectUpdates).length > 0) {
    await db.batch([
      db.update(posts).set(postUpdates).where(eq(posts.id, project.id)),
      db.update(projects).set(projectUpdates).where(eq(projects.id, project.id)),
    ]);
  } else {
    await db.update(posts).set(postUpdates).where(eq(posts.id, project.id)).run();
  }

  return Response.json({ success: true });
}
