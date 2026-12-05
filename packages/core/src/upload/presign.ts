import { createId } from "@paralleldrive/cuid2";
import type { Database } from "@modparks/core/db/client";
import { buildR2Key } from "@modparks/core/r2";
import { isAllowedUpload, isUploadType, MAX_UPLOAD_BYTES, NEW_PROJECT_SLUG, type UploadType } from "@modparks/core/upload/fileTypes";
import { checkProjectUploadAccess, type UploadAccess, type UploadActor } from "@modparks/core/upload/access";

/**
 * アップロード前の署名付き URL 発行で行う検証とキーの組み立て。失敗はそのまま HTTP 応答に使う。
 */
export interface PresignRequest {
  fileName: string;
  contentType: string;
  type: UploadType;
  fileSize: number;
  projectSlug?: string;
}

export type Rejection = { ok: false; status: number; error: string };
type Parsed = { ok: true; value: PresignRequest } | Rejection;

const invalid = (error: string, status = 400): Rejection => ({ ok: false, status, error });

/**
 * 本文を検証する。
 *
 * type は R2 キーの先頭にそのまま埋め込まれるので、型アサーションでは足りない。
 * `../evil` のような値が通ると、バケットの任意プレフィックスへの署名を発行できてしまう。
 * fileSize も必須。presigned URL の PUT は Worker を通らないため、
 * ここで確定させたバイト数を署名に焼き込む以外に上限を効かせる手段が無い。
 */
export function parsePresignRequest(body: unknown): Parsed {
  const { fileName, contentType, type, projectSlug, fileSize } = (body ?? {}) as Record<string, unknown>;

  if (typeof fileName !== "string" || !fileName) return invalid("Missing fields");
  if (typeof contentType !== "string" || !contentType) return invalid("Missing fields");
  if (!isUploadType(type)) return invalid("Invalid type");
  if (typeof fileSize !== "number" || !Number.isInteger(fileSize) || fileSize <= 0) return invalid("Missing or invalid fileSize");
  if (fileSize > MAX_UPLOAD_BYTES) return invalid(`File size exceeds ${MAX_UPLOAD_BYTES / 1024 / 1024}MB limit`, 413);
  if (projectSlug !== undefined && typeof projectSlug !== "string") return invalid("Missing fields");
  if (type !== "avatar" && !projectSlug) return invalid("Missing projectSlug");

  return { ok: true, value: { fileName, contentType, type, fileSize, projectSlug } };
}

/**
 * アップロード先に対する権限を確認する。
 *
 * 未保存プロジェクトはまだ DB にレコードが無く所有権を確認できない。
 * 誰でも通せてしまう経路なので、アイコン（画像）に限定したうえで
 * キーを呼び出し元のユーザーIDで区切り、影響範囲を閉じる（キー生成は buildUploadKey 側）。
 */
export async function authorizePresign(db: Database, req: PresignRequest, actor: UploadActor): Promise<UploadAccess> {
  if (req.type === "avatar") return { ok: true };
  if (req.projectSlug !== NEW_PROJECT_SLUG) return checkProjectUploadAccess(db, req.projectSlug!, actor);
  if (req.type !== "icon") return invalid("Invalid type for new project");
  return { ok: true };
}

const EXECUTABLE_EXTENSIONS = [".exe", ".msi", ".dmg", ".app"];
const EXECUTABLE_TIERS = ["member", "trusted", "veteran"];

/** 種類・拡張子の許可。実行ファイルだけは信頼段階を理由に断るので、文言を分ける */
export function checkPresignFileType(req: PresignRequest, projectType: string | undefined, userTier: string): Rejection | null {
  if (isAllowedUpload(req.type, req.contentType, req.fileName, projectType, userTier)) return null;

  const name = req.fileName.toLowerCase();
  const isExecutable = EXECUTABLE_EXTENSIONS.some((ext) => name.endsWith(ext));
  if (isExecutable && projectType === "other" && !EXECUTABLE_TIERS.includes(userTier)) {
    return invalid("Only users with Member tier or higher can upload executable files.", 403);
  }
  return invalid(`Invalid file type for ${req.type}`);
}

export function buildUploadKey(req: PresignRequest, actor: UploadActor): string {
  const uniqueId = createId();
  const safeFileName = req.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");

  if (req.type !== "avatar" && req.projectSlug === NEW_PROJECT_SLUG) {
    return `${req.type}/${NEW_PROJECT_SLUG}/${actor.id}/${Date.now()}/${uniqueId}/${safeFileName}`;
  }
  const slugOrId = req.type === "avatar" ? actor.id : req.projectSlug!;
  return buildR2Key(req.type, slugOrId, `${uniqueId}/${safeFileName}`);
}
