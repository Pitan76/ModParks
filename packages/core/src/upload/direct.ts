import type { Database } from "@modparks/core/db/client";
import { isAllowedUpload, uploadTypeFromKey, MAX_UPLOAD_BYTES, NEW_PROJECT_SLUG, UPLOAD_TYPES } from "@modparks/core/upload/fileTypes";
import { checkProjectUploadAccess, type UploadActor } from "@modparks/core/upload/access";

/**
 * Worker 経由の直接アップロード（S3 クレデンシャル未設定時の経路）で行う、キーと中身の検証。
 * presign と同じ条件にそろえる。片方だけ緩むとそちらが素通り口になるため。
 */
export type KeyCheck = { ok: true; projectType?: string } | { ok: false; status: number; error: string };

const OK: KeyCheck = { ok: true };
const deny = (error: string, status = 403): KeyCheck => ({ ok: false, status, error });

/** アバターは本人の領域だけ。プロジェクト配下は所有権を DB で確認する */
const isOwnAvatarKey = (key: string, actor: UploadActor) => key.startsWith(`avatar/${actor.id}/`);
const hasAllowedPrefix = (key: string) => UPLOAD_TYPES.some((type) => key.startsWith(`${type}/`));

/**
 * presign が発行する未保存プロジェクト用キーは `icon/new-project/<userId>/...` の形。
 * ここを素通しにすると認証さえ通れば誰でも公開プレフィックス配下へ書けてしまう
 * （自オリジンでの保存型 XSS になる）ため、用途と所有者を必ず突き合わせる。
 */
function checkNewProjectKey(key: string, parts: string[], actor: UploadActor): KeyCheck {
  if (!key.startsWith("icon/")) return deny("Forbidden: Invalid key");
  if (parts[2] !== actor.id) return deny("Forbidden: Invalid key");
  return OK;
}

/** キーの形と、その宛先に対する書き込み権限をまとめて検証する */
export async function checkUploadKey(db: Database, key: string, actor: UploadActor): Promise<KeyCheck> {
  if (isOwnAvatarKey(key, actor)) return OK;
  if (!hasAllowedPrefix(key)) return deny("Forbidden: Invalid key prefix");
  if (key.startsWith("avatar/")) return deny("Forbidden: Invalid key");

  const parts = key.split("/");
  if (parts.length < 3) return deny("Forbidden: Invalid key format");
  if (parts[1] === NEW_PROJECT_SLUG) return checkNewProjectKey(key, parts, actor);
  return checkProjectUploadAccess(db, parts[1], actor);
}

/**
 * 保存する Content-Type とサイズを検証する。
 * 保存した Content-Type は配信時にそのまま返る可能性があるので、presign と同じ許可リストを通す。
 */
export function checkUploadPayload(key: string, contentType: string, contentLength: number, projectType?: string, userTier?: string): KeyCheck {
  if (contentLength > MAX_UPLOAD_BYTES) return deny(`File size exceeds ${MAX_UPLOAD_BYTES / 1024 / 1024}MB limit`, 413);

  const uploadType = uploadTypeFromKey(key);
  const fileName = key.split("/").pop() ?? "";
  if (!uploadType) return deny("Invalid file type", 400);
  if (!isAllowedUpload(uploadType, contentType, fileName, projectType, userTier)) return deny("Invalid file type", 400);
  return OK;
}
