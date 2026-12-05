import { nextApiContext } from "@/lib/http/apiContext";
import * as handler from "@modparks/core/api/v1/user";

/** 本体は core にあり、modparks-api からも同じものを呼んでいる */
export async function GET(request: Request, { params }: { params: Promise<{ username: string }> }) {
  return handler.get(await nextApiContext(), request, await params);
}
