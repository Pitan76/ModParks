import type { ApiContext } from "../context";
import { readAppSettings } from "../../config/readSettings";
import { resolveViewer } from "@modparks/core/api-auth";
import { listIdeaPosts } from "@modparks/core/queries/postList";
import { toApiIdea } from "@modparks/core/api/toApi";
import type { ApiIdea, ApiIdeaPrivate, PaginatedResponse } from "@modparks/core/types/api";
import { withPublicCache } from "@modparks/core/http/cache";

export async function get(ctx: ApiContext, request: Request) {
  const { db } = ctx;
  const viewer = await resolveViewer(db, request);

  const { searchParams } = new URL(request.url);
  const limitParam = parseInt(searchParams.get("limit") || "");
  const appSettings = await readAppSettings(ctx.kv);
  const limit = isNaN(limitParam) ? appSettings.apiDefaultLimit : Math.min(limitParam, appSettings.apiMaxLimit);
  const offsetParam = parseInt(searchParams.get("offset") || "0");
  const offset = isNaN(offsetParam) ? 0 : Math.max(0, offsetParam);

  const rows = await listIdeaPosts(db, { viewerId: viewer.userId, limit: offset + limit });
  const page = rows.slice(offset, offset + limit);

  const data = page.map((row) => toApiIdea(row, viewer)) as ApiIdea[] | ApiIdeaPrivate[];

  const response: PaginatedResponse<ApiIdea> = {
    data: data as ApiIdea[],
    meta: { limit, offset, count: data.length },
  };

  return withPublicCache(Response.json(response));
}
