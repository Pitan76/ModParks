import { nextAuthedApiContext } from "@/lib/http/apiContext";
import * as handler from "@modparks/core/api/v1/projectComments";

/** 本体は core にあり、modparks-api からも同じものを呼んでいる */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler.get(await nextAuthedApiContext(), request, await params);
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler.post(await nextAuthedApiContext(), request, await params);
}
