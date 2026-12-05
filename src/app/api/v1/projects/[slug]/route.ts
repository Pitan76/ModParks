import { nextApiContext } from "@/lib/http/apiContext";
import * as handler from "@modparks/core/api/v1/projectDetail";

/** 本体は core にあり、modparks-api からも同じものを呼んでいる */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler.get(await nextApiContext(), request, await params);
}

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler.patch(await nextApiContext(), request, await params);
}
