/**
 * id_token の署名鍵（OAUTH_ID_TOKEN_KEY）。
 * 開発時は process.env、本番の Workers では Cloudflare の env にしか無いため両方を見る。
 */
export async function readIdTokenKey(): Promise<string | undefined> {
  if (process.env.OAUTH_ID_TOKEN_KEY) return process.env.OAUTH_ID_TOKEN_KEY;
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const { env } = await getCloudflareContext({ async: true });
  return (env as unknown as Record<string, string>).OAUTH_ID_TOKEN_KEY;
}
