import { nextApiContext } from "@/lib/http/apiContext";
import { getAuthWorker } from "@/lib/services/auth";
import * as handler from "@modparks/core/api/v1/login";

/** 本体は core にあり、modparks-api からも同じものを呼んでいる */
export async function POST(request: Request) {
  return handler.post({ ...(await nextApiContext()), authWorker: await getAuthWorker() }, request);
}
