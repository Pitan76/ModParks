import { nextAuthedApiContext } from "@/lib/http/apiContext";
import * as handler from "@modparks/core/api/v1/collection";

/** 本体は core にあり、modparks-api からも同じものを呼んでいる */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handler.put(await nextAuthedApiContext(), request, await params);
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handler.del(await nextAuthedApiContext(), request, await params);
}
