import { nextAuthedApiContext } from "@/lib/http/apiContext";
import * as handler from "@modparks/core/api/v1/userFollow";

/** 本体は core にあり、modparks-api からも同じものを呼んでいる */
export async function POST(request: Request, { params }: { params: Promise<{ username: string }> }) {
  return handler.post(await nextAuthedApiContext(), request, await params);
}

export async function DELETE(request: Request, { params }: { params: Promise<{ username: string }> }) {
  return handler.del(await nextAuthedApiContext(), request, await params);
}
