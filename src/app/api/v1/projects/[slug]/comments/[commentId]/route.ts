import { nextAuthedApiContext } from "@/lib/http/apiContext";
import * as handler from "@modparks/core/api/v1/projectComment";

/** 本体は core にあり、modparks-api からも同じものを呼んでいる */
export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string, commentId: string }> }) {
  return handler.patch(await nextAuthedApiContext(), request, await params);
}

export async function DELETE(request: Request, { params }: { params: Promise<{ slug: string, commentId: string }> }) {
  return handler.del(await nextAuthedApiContext(), request, await params);
}
