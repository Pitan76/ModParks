/** UserInfo エンドポイント。実体は core（modparks-api と共有） */
import { getDatabase } from "@/lib/db";
import { userinfoResponse } from "@modparks/core/oauth/endpoints";

export async function GET(request: Request) {
  return userinfoResponse(await getDatabase(), request);
}
