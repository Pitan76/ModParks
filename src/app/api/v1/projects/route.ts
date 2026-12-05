import { nextApiContext } from "@/lib/http/apiContext";
import * as handler from "@modparks/core/api/v1/projects";

/** 本体は core にあり、modparks-api からも同じものを呼んでいる */
export async function GET(request: Request) {
  return handler.get(await nextApiContext(), request);
}

export async function POST(request: Request) {
  return handler.post(await nextApiContext(), request);
}
