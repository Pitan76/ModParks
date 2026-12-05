import { nextApiContext } from "@/lib/http/apiContext";
import * as handler from "@modparks/core/api/v1/profile";

/** 本体は core にあり、modparks-api からも同じものを呼んでいる */
export async function PUT(request: Request) {
  return handler.put(await nextApiContext(), request);
}
