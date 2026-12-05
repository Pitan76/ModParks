import { createId } from "@paralleldrive/cuid2";
import type { Database } from "@modparks/core/db/client";
import type { JarClient } from "@modparks/core/jar/client";
import { buildR2Key, r2PublicUrl, uploadToR2 } from "@modparks/core/r2";
import { isAllowedUpload } from "@modparks/core/upload/fileTypes";
import { getTrustState } from "@modparks/core/services/trust";
import { isAllowedExternalUrl } from "@modparks/core/validations";

/** 公開 API のアップロードに要る環境の部品。Next と modparks-api がそれぞれ揃える */
export type VersionUploadContext = {
  bucket: R2Bucket;
  r2PublicUrl: string | undefined;
  jar: JarClient;
  recipeCdn: { url: string; useApi: boolean };
};

export type VersionFile = { fileUrl: string; fileName: string; fileSize: number | null };

type UploadProject = { slug: string; type: string };

/** 公開 API の上限。UI 経由と違い、署名付き URL を使わず本文で受けるため */
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const EXECUTABLE_EXTS = [".exe", ".msi", ".dmg", ".app"];
const EXECUTABLE_TIERS = ["member", "trusted", "veteran"];

const errorJson = (error: string, status: number) => Response.json({ error }, { status });

/** 許可されない種類のときの応答。実行ファイルだけは信頼段階が理由なので文言を分ける */
function rejectFileType(fileName: string, projectType: string, tier: string): Response {
  const isExecutable = EXECUTABLE_EXTS.some((ext) => fileName.toLowerCase().endsWith(ext));
  if (isExecutable && projectType === "other" && !EXECUTABLE_TIERS.includes(tier)) {
    return errorJson("Only users with Member tier or higher can upload executable files (e.g. .exe).", 403);
  }

  const allowedMsg = projectType === "other"
    ? "Only .jar, .zip, .exe, .msi, .dmg, and .app files are allowed (executables require Member tier)."
    : "Only .jar and .zip files are allowed.";
  return errorJson(`Invalid file type. ${allowedMsg}`, 400);
}

/** レシピ抽出は付随処理なので、失敗してもバージョン登録は続ける */
async function extractRecipesQuietly(ctx: VersionUploadContext, key: string) {
  try {
    const { count } = await ctx.jar.extractRecipes({ kind: "r2", key }, ctx.recipeCdn.url, ctx.recipeCdn.useApi);
    console.log(`Extracted and uploaded ${count} recipe/tag/texture files (CDN API: ${ctx.recipeCdn.useApi}).`);
  } catch (err) {
    console.error("Failed to extract recipes from jar:", err);
  }
}

async function storeUploadedFile(ctx: VersionUploadContext, project: UploadProject, file: File, extract: boolean): Promise<VersionFile | Response> {
  const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = buildR2Key("mod", project.slug, `${createId()}/${safeFileName}`);
  try {
    await uploadToR2(ctx.bucket, key, await file.arrayBuffer(), file.type || "application/java-archive");
  } catch (err) {
    console.error("Upload Error:", err);
    return errorJson("Failed to upload file to R2", 500);
  }

  if (extract && (file.name.endsWith(".jar") || file.name.endsWith(".zip"))) await extractRecipesQuietly(ctx, key);

  return { fileUrl: r2PublicUrl(ctx.r2PublicUrl, key), fileName: file.name, fileSize: file.size };
}

async function acceptUploadedFile(ctx: VersionUploadContext, db: Database, userId: string, project: UploadProject, file: File, formData: FormData) {
  if (file.size > MAX_UPLOAD_BYTES) return errorJson("File size exceeds 5MB limit", 413);

  const { tier } = await getTrustState(db, userId);
  if (!isAllowedUpload("mod", file.type || "", file.name, project.type, tier)) return rejectFileType(file.name, project.type, tier);

  return storeUploadedFile(ctx, project, file, formData.get("extractRecipes") === "true");
}

/**
 * フォームからバージョンのファイルを決める。本文のファイルは R2 へ置き、URL 指定は許可ドメインだけ通す。
 * @returns ファイル情報。受け付けられないときは返すべき応答
 */
export async function resolveVersionFile(ctx: VersionUploadContext, db: Database, userId: string, project: UploadProject, formData: FormData): Promise<VersionFile | Response> {
  const file = formData.get("file") as File | null;
  const fileUrl = formData.get("fileUrl") as string | null;
  if (!file && !fileUrl) return errorJson("file or fileUrl is required", 400);
  if (file) return acceptUploadedFile(ctx, db, userId, project, file, formData);

  if (!isAllowedExternalUrl(fileUrl!)) return errorJson("Invalid external URL domain", 400);
  const fileName = (formData.get("fileName") as string | null) || fileUrl!.split("/").pop() || "external-file";
  const fileSize = formData.get("fileSize") ? Number(formData.get("fileSize")) : null;

  return { fileUrl: fileUrl!, fileName, fileSize };
}
