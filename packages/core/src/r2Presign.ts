/**
 * R2 の S3 互換 API を使って、ブラウザ → R2 へ直接 PUT するための
 * 署名付き（presigned）アップロード URL を発行する。
 *
 * これが使えると、アップロードのバイト転送が OpenNext Worker を一切通らなくなり、
 * Worker の CPU / メモリ負荷が発生しない（=「Worker を通すが軽くする」ストリーム化の一歩先）。
 *
 * S3 クレデンシャル（R2 の Access Key ID / Secret）が環境に無い場合は null を返し、
 * 呼び出し側は従来の /api/upload/direct（Worker 経由）にフォールバックする。
 */
import { AwsClient } from "aws4fetch";

export interface R2S3Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

/** 環境変数から R2 の S3 設定を読む。クレデンシャル未設定（=Worker 経由の direct へ回す）なら null */
export function r2S3ConfigFrom(env: object): R2S3Config | null {
  const e = env as Record<string, unknown>;
  const [accountId, accessKeyId, secretAccessKey, bucket] = [e.CLOUDFLARE_ACCOUNT_ID, e.R2_ACCESS_KEY_ID, e.R2_SECRET_ACCESS_KEY, e.R2_BUCKET_NAME];
  if (typeof accountId !== "string" || typeof accessKeyId !== "string" || typeof secretAccessKey !== "string" || typeof bucket !== "string") return null;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

/**
 * 指定キーへの PUT 用 presigned URL を生成する。
 *
 * contentLength を署名対象ヘッダに入れるのが要点。presigned URL による PUT は
 * Worker を通らないので、/api/upload/direct のサイズ上限が一切効かない。
 * Content-Length を SignedHeaders に含めておけば、宣言と違うサイズを送った
 * 時点で R2 側の署名検証が落ちるため、サーバーが認めたバイト数しか書けない。
 * （ブラウザは File を body にすると必ず実バイト数を Content-Length に入れる）
 *
 * @param key     R2 オブジェクトキー
 * @param config  R2 S3 設定
 * @param contentLength 許可するバイト数。PUT はこの長さちょうどでなければ失敗する
 * @param expiresSeconds 有効期限（秒）。既定 600（10分）
 */
export async function createPresignedPutUrl(
  key: string,
  config: R2S3Config,
  contentLength: number,
  expiresSeconds = 600
): Promise<string> {
  const client = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    service: "s3",
    region: "auto",
  });

  // キーはスラッシュ区切りの各セグメントのみエンコード（区切りの "/" は保持）
  const encodedKey = key.split("/").map(encodeURIComponent).join("/");
  const endpoint = `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucket}/${encodedKey}`;

  const signed = await client.sign(
    `${endpoint}?X-Amz-Expires=${expiresSeconds}`,
    {
      method: "PUT",
      headers: { "content-length": String(contentLength) },
      aws: { signQuery: true },
    }
  );

  return signed.url;
}
