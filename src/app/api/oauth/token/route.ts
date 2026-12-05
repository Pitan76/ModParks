/** トークンエンドポイント。実体は core（modparks-api と共有） */
import { getDatabase } from "@/lib/db";
import { tokenEndpointResponse } from "@modparks/core/oauth/endpoints";
import { readIdTokenKey } from "@/lib/oauth/idTokenKey";

export async function POST(request: Request) {
  return tokenEndpointResponse({ db: await getDatabase(), idTokenKey: await readIdTokenKey() }, request);
}
