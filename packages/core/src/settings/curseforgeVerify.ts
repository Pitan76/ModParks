import type { Database } from "@modparks/core/db/client";
import { userSettings } from "@modparks/core/db/schema";
import { eq } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { fetchCfProject, projectContainsCode } from "@modparks/core/curseforge";

/**
 * CurseForge プロジェクトの所有確認（チャレンジコード方式）。
 * Next の Server Action と modparks-api の両方から呼ぶ。
 */

const CODE_PREFIX = "modparks-verify-";

export type CfVerifyResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * 所有確認コードを発行し、対象プロジェクトIDとともに保存する。
 * ユーザーはこのコードを CurseForge プロジェクトの公開フィールドに記載する。
 */
export async function startCfVerification(db: Database, userId: string, projectId: string): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const ref = projectId.trim();
  if (!ref) return { ok: false, error: "projectIdRequired" };

  const code = CODE_PREFIX + createId();
  await db.update(userSettings).set({
    curseforgeProjectId: ref,
    curseforgeVerifyCode: code,
    curseforgeVerifiedAt: null,
    curseforgeAuthorId: null,
  }).where(eq(userSettings.userId, userId));

  return { ok: true, code };
}

/**
 * プロジェクトの公開フィールドに確認コードが記載されているかを検証し、
 * 一致すればその作者IDを所有確認済みとして保存する。
 * @param apiKey CurseForge のコンソールキー。渡さなければ process.env から取る（Next 側）
 */
export async function confirmCfVerification(db: Database, userId: string, apiKey?: string): Promise<CfVerifyResult> {

  const settings = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).get();
  if (!settings?.curseforgeProjectId || !settings.curseforgeVerifyCode) {
    return { ok: false, error: "notStarted" };
  }

  const project = await fetchCfProject(settings.curseforgeProjectId, apiKey);
  if (!project) return { ok: false, error: "projectNotFound" };
  if (!projectContainsCode(project, settings.curseforgeVerifyCode)) {
    return { ok: false, error: "codeNotFound" };
  }

  const authorId = project.authors?.[0]?.id;
  if (!authorId) return { ok: false, error: "noAuthor" };

  await db.update(userSettings).set({
    curseforgeAuthorId: authorId.toString(),
    curseforgeVerifiedAt: new Date(),
    curseforgeVerifyCode: null,
  }).where(eq(userSettings.userId, userId));

  return { ok: true };
}
