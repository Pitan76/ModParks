/** id_token 検証用の公開鍵（JWKS）。実体は core（modparks-api と共有） */
import { jwksResponse } from "@modparks/core/oauth/endpoints";
import { readIdTokenKey } from "@/lib/oauth/idTokenKey";

export async function GET() {
  return jwksResponse(await readIdTokenKey());
}
