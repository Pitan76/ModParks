import { nextApiContext } from "@/lib/http/apiContext";
import * as handler from "@modparks/core/api/v1/ideaDetail";

/** 本体は core にあり、modparks-api からも同じものを呼んでいる */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handler.get(await nextApiContext(), request, await params);
}
