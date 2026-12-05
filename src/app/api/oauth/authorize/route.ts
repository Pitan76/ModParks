/** 認可エンドポイント。実体は core（modparks-api と共有） */
import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { authorizeResponse } from "@modparks/core/oauth/authorize";

export async function GET(request: Request) {
  const session = await auth();
  return authorizeResponse(await getDatabase(), request, session?.user?.id ?? null);
}
