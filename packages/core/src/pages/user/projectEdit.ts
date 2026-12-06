import { desc, eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { posts, versionIdeas, versions } from "@modparks/core/db/schema";
import { isAdminUser } from "@modparks/core/auth/roles";
import { r2KeyFromUrl } from "@modparks/core/r2";
import { getProjectBySlug } from "@modparks/core/queries/projectQuery";
import { displayDownloadsSql } from "@modparks/core/queries/versionList";
import { getProjectDependencies } from "@modparks/core/queries/dependency";
import { getPublicProjectMedia } from "@modparks/core/queries/projectMedia";
import { selectTags } from "@modparks/core/queries/masterData";
import { getProjectMembers } from "@modparks/core/projects/memberList";
import { loadVersionUploadContext } from "@modparks/core/projects/versionUploadContext";
import type { UserPageContext } from "./context";

/** 編集画面のバージョン一覧。アーカイブ済みも含め、紐づくアイデアの題名を添える */
async function editableVersions(db: Database, projectId: string, r2PublicUrl: string) {
  const rows = await db
    .select({
      id: versions.id, versionNumber: versions.versionNumber, mcVersions: versions.mcVersions, loaders: versions.loaders,
      createdAt: versions.createdAt, downloads: displayDownloadsSql, changelog: versions.changelog,
      releaseChannel: versions.releaseChannel, fileUrl: versions.fileUrl, archivedAt: versions.archivedAt,
      projectId: versions.projectId, uploaderId: versions.uploaderId, ideaId: versionIdeas.ideaId, ideaTitle: posts.title,
    })
    .from(versions)
    .leftJoin(versionIdeas, eq(versions.id, versionIdeas.versionId))
    .leftJoin(posts, eq(versionIdeas.ideaId, posts.id))
    .where(eq(versions.projectId, projectId))
    .orderBy(desc(versions.createdAt))
    .all();
  // レシピ・テクスチャの抽出は R2 に実体があるファイルだけができる
  return rows.map((v) => ({ ...v, isExternal: !!v.fileUrl && r2KeyFromUrl(r2PublicUrl, v.fileUrl) === null, canExtractRecipes: !!v.fileUrl }));
}

/**
 * プロジェクト編集画面。編集できるのは作者・メンバー・管理者だけで、それ以外は forbidden を返す
 * （画面はプロジェクトのページへ戻す）。旧 slug で来たら新しい slug を返し、画面が URL を差し替える。
 */
export async function projectEditPage({ db, userId, query, r2PublicUrl }: UserPageContext) {
  const project = await getProjectBySlug(db, query.get("slug") ?? "");
  if (!project) return { status: "notFound" as const };
  if (project.redirectSlug) return { status: "redirect" as const, slug: project.redirectSlug };

  const members = await getProjectMembers(db, project.id);
  const isOwner = project.authorId === userId;
  const canEdit = isOwner || members.some((m) => m.id === userId) || (await isAdminUser(db, userId));
  if (!canEdit) return { status: "forbidden" as const };

  const [projectVersions, dependencies, media, uploadContext, availableTags] = await Promise.all([
    editableVersions(db, project.id, r2PublicUrl),
    getProjectDependencies(db, project.id),
    getPublicProjectMedia(db, project.id),
    loadVersionUploadContext(db, project, userId),
    selectTags(db),
  ]);
  return { status: "ok" as const, project, members, isOwner, userId, projectVersions, dependencies, media, uploadContext, availableTags };
}
