/**
 * 認可サーバーのメタデータ本体。
 *
 * 公開URLは /.well-known/openid-configuration と /.well-known/oauth-authorization-server で、
 * next.config.ts の rewrites からここへ流している。
 * app/ 直下にドット始まりのディレクトリを置くとビルドが解決できないため、この形にしている。
 */
import { metadataResponse } from "@modparks/core/oauth/endpoints";

export async function GET() {
  return metadataResponse();
}
