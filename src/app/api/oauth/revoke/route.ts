/** トークン失効エンドポイント（RFC 7009）。実体は core（modparks-api と共有） */
import { getDatabase } from "@/lib/db";
import { revokeResponse } from "@modparks/core/oauth/endpoints";

export async function POST(request: Request) {
  return revokeResponse(await getDatabase(), request);
}
