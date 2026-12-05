import type { Context, Hono } from "hono";
import { isAdminUser } from "@modparks/core/auth/roles";
import { isFeatureAvailable, readRuntimeConfig } from "@modparks/core/runtime/config";
import { getTrustState } from "@modparks/core/services/trust";
import { r2PublicUrl, uploadToR2 } from "@modparks/core/r2";
import { createPresignedPutUrl, r2S3ConfigFrom } from "@modparks/core/r2Presign";
import type { UploadActor } from "@modparks/core/upload/access";
import * as presign from "@modparks/core/upload/presign";
import { checkUploadKey, checkUploadPayload } from "@modparks/core/upload/direct";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * ファイルのアップロード（/api/app/upload/*）。以前は Next の /api/upload/*。応答の形は移設前と同じ。
 *
 * 本番は R2 の S3 互換 API で署名付き URL を発行し、ブラウザから R2 へ直接 PUT させる（転送が Worker を通らない）。
 * S3 クレデンシャルが未設定なら、Worker 経由の direct に回す。
 */
const DIRECT_PATH = "/api/app/upload/direct";

const disabled = (c: Ctx) => c.json({ error: "Uploads are temporarily disabled" }, 503, { "Retry-After": "3600" });
const reject = (c: Ctx, r: { status: number; error: string }) => c.json({ error: r.error }, r.status as 400);

/** 機能停止と本人確認をまとめる。通れば DB と、権限判定に使う主体を返す */
async function begin(c: Ctx) {
  if (!isFeatureAvailable(await readRuntimeConfig(c.env.SETTINGS_KV), "upload")) return disabled(c);
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const actor: UploadActor = { id: auth.userId, isAdmin: await isAdminUser(auth.db, auth.userId) };
  return { db: auth.db, actor };
}

async function resolveUploadUrl(env: ApiWorkerEnv, key: string, fileSize: number): Promise<string> {
  const s3 = r2S3ConfigFrom(env);
  if (!s3) return `${DIRECT_PATH}?key=${encodeURIComponent(key)}`;
  return createPresignedPutUrl(key, s3, fileSize);
}

async function postPresign(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;

  const parsed = presign.parsePresignRequest(await c.req.json().catch(() => null));
  if (!parsed.ok) return reject(c, parsed);
  const access = await presign.authorizePresign(s.db, parsed.value, s.actor);
  if (!access.ok) return reject(c, access);

  const { tier } = await getTrustState(s.db, s.actor.id);
  const typeError = presign.checkPresignFileType(parsed.value, access.projectType, tier);
  if (typeError) return reject(c, typeError);

  const key = presign.buildUploadKey(parsed.value, s.actor);
  try {
    return c.json({ key, uploadUrl: await resolveUploadUrl(c.env, key, parsed.value.fileSize), publicUrl: r2PublicUrl(c.env.R2_PUBLIC_URL, key) });
  } catch (err) {
    // 署名失敗時は direct へ回さず可視化する（設定ミスを黙って握りつぶさない）
    console.error("Failed to create presigned URL:", err);
    return c.json({ error: "Failed to create upload URL" }, 500);
  }
}

/**
 * Content-Length が付いた本文は長さ既知のストリームなので、全体をバッファに読まずそのまま R2 へ流す。
 * 長さ不明のストリームは R2 の put() が受け付けないため、Content-Length は必須。
 */
async function putDirect(c: Ctx) {
  const s = await begin(c);
  if (s instanceof Response) return s;
  const key = c.req.query("key");
  if (!key) return c.json({ error: "Missing key" }, 400);

  const keyCheck = await checkUploadKey(s.db, key, s.actor);
  if (!keyCheck.ok) return reject(c, keyCheck);
  const contentLength = Number(c.req.header("content-length"));
  if (!Number.isInteger(contentLength) || contentLength <= 0) return c.json({ error: "Missing or invalid Content-Length" }, 411);

  const { tier } = await getTrustState(s.db, s.actor.id);
  const contentType = c.req.header("content-type") || "application/octet-stream";
  const payloadCheck = checkUploadPayload(key, contentType, contentLength, keyCheck.projectType, tier);
  if (!payloadCheck.ok) return reject(c, payloadCheck);
  const body = c.req.raw.body;
  if (!body) return c.json({ error: "No file provided" }, 400);

  try {
    await uploadToR2(c.env.modparks_storage, key, body, contentType);
  } catch (err) {
    console.error("Upload Error:", err);
    return c.json({ error: "Failed to upload file" }, 500);
  }
  return c.json({ success: true, key });
}

export function registerUploadApi(app: Hono<Env>) {
  app.post("/api/app/upload/presign", postPresign);
  app.put(DIRECT_PATH, putDirect);
  app.all("/api/app/upload/presign", (c: Context) => c.body(null, 405));
  app.all(DIRECT_PATH, (c: Context) => c.body(null, 405));
}
