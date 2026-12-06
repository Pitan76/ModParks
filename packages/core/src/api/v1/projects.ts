import type { ApiContext } from "../context";
import { readAppSettings } from "../../config/readSettings";
import { validateApiKey } from "@modparks/core/api-auth";
import { eq, and } from "drizzle-orm";
import type { ApiProject, PaginatedResponse } from "@modparks/core/types/api-v1";
import { createId } from "@paralleldrive/cuid2";
import { withPublicCache } from "@modparks/core/http/cache";
import { posts, projects, userProfiles } from "@modparks/core/db/schema";
import { CONTENT_TYPES, isContentType, type ContentType } from "@modparks/core/data/projectTypes";
import { listProjectPosts, type ProjectListSort } from "@modparks/core/queries/postList";
import { toApiProjectV1 } from "@modparks/core/api/toApiV1";

/**
 * v1 互換シム。
 *
 * v1 のフィールド名（name/description/status）は廃止したドメインの用語なので、
 * 内部では使わず、この境界だけで posts/projects から詰め替える。
 * 詳細は docs-md/DESIGN.md の「15. 外部ツールへの影響」を参照。
 */
/** v1 の sort パラメータを共有クエリの並び順へ写す。既定は downloads（v1 の従来挙動） */
function toListSort(raw: string | null): ProjectListSort {
  if (raw === "updated") return "updated";
  if (raw === "newest") return "newest";
  return "downloads";
}

export async function get(ctx: ApiContext, request: Request) {
  const { db } = ctx;

  const { searchParams } = new URL(request.url);

  const limitParam = parseInt(searchParams.get("limit") || "");
  const appSettings = await readAppSettings(ctx.kv);
  const limit = isNaN(limitParam) ? appSettings.apiDefaultLimit : Math.min(limitParam, appSettings.apiMaxLimit);
  const offsetParam = parseInt(searchParams.get("offset") || "0");
  const offset = isNaN(offsetParam) ? 0 : Math.max(0, offsetParam);

  const type = searchParams.get("type");
  const q = searchParams.get("q");
  const author = searchParams.get("author");

  let authorId: string | undefined;
  // 自分自身の一覧を見るときだけ非公開を含める。他人の author= 指定では常に公開分のみ
  let includeHidden = false;
  if (author) {
    const authorProfile = await db
      .select({ userId: userProfiles.userId })
      .from(userProfiles)
      .where(eq(userProfiles.username, author))
      .get();
    if (!authorProfile) {
      const empty: PaginatedResponse<ApiProject> = { data: [], meta: { limit, offset, count: 0 } };
      return withPublicCache(Response.json(empty));
    }
    authorId = authorProfile.userId;

    const auth = await validateApiKey(db, request);
    includeHidden = !!auth.valid && auth.userId === authorId;
  }

  const rows = await listProjectPosts(db, {
    authorId,
    includeHidden,
    // v1 は author= を伴わない一覧で自分の下書きを返さない契約
    publicOnly: true,
    type: type && (CONTENT_TYPES as readonly string[]).includes(type) ? (type as ContentType) : undefined,
    q: q ?? undefined,
    sort: toListSort(searchParams.get("sort")),
    limit,
    offset,
  });

  const data = rows.map(toApiProjectV1);
  const response: PaginatedResponse<ApiProject> = { data, meta: { limit, offset, count: data.length } };
  return withPublicCache(Response.json(response));
}

export async function post(ctx: ApiContext, request: Request) {
  const { db } = ctx;

  const auth = await validateApiKey(db, request);
  if (!auth.valid || !auth.userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown> | null;
  try {
    body = await request.json();
  } catch (e) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = typeof body?.name === "string" ? body.name : "";
  const slug = typeof body?.slug === "string" ? body.slug : "";
  const description = typeof body?.description === "string" ? body.description : "";
  const type = body?.type;

  if (!name || !slug || !type) {
    return Response.json({ error: "name, slug, and type are required" }, { status: 400 });
  }
  if (!isContentType(type)) {
    return Response.json({ error: "Invalid type" }, { status: 400 });
  }

  const existing = await db.select({ id: posts.id }).from(posts).where(and(eq(posts.kind, "project"), eq(posts.slug, slug))).get();
  if (existing) {
    return Response.json({ error: "Slug is already taken" }, { status: 409 });
  }

  const id = createId();

  // posts と projects は必ず同時に作る（DESIGN.md 12章）。D1 は transaction() 非対応のため batch を使う。
  await db.batch([
    db.insert(posts).values({
      id,
      authorId: auth.userId,
      kind: "project",
      slug,
      title: name,
      body: description || "",
      bodyFormat: "markdown",
      visibility: "draft",
    }),
    db.insert(projects).values({
      id,
      type,
      license: "All Rights Reserved",
    }),
  ]);

  return Response.json({ success: true, data: { id, slug, name, type } });
}
