import { createId } from "@paralleldrive/cuid2";
import { posts, projects } from "@modparks/core/db/schema";
import { findProjectPostBySlug } from "@modparks/core/queries/post";
import { fetchCfAuthorProjects } from "@modparks/core/curseforge";
import { chunkRows } from "@modparks/core/db/chunkRows";
import { isImportError, verifiedCfAuthorId, type ImportDeps, type ImportedProject } from "@modparks/core/import/sources";

/**
 * 一括インポートの実行。選んだ候補を下書きのプロジェクトとして登録する。
 * Next の Server Action と modparks-api の両方から呼ぶ。戻り値は移設前の Server Action と同じ形。
 */

export type ImportSource = "modrinth" | "curseforge";

type NewProject = { post: typeof posts.$inferInsert; project: typeof projects.$inferInsert };

/** 下で組み立てる 1 行あたりの列数。D1 のバインド上限に収まるよう分割幅の算出に使う */
const POST_INSERT_COLUMNS = 8;
const PROJECT_INSERT_COLUMNS = 9;

/**
 * CurseForge はクライアントが送った候補を信用せず、所有確認済み作者のプロジェクト集合を
 * 取り直して照合する（この操作は直接呼び出せるため、他人のプロジェクトを奪えないように）。
 * @returns Modrinth なら null（照合しない）
 */
async function allowedCfIds(deps: ImportDeps, userId: string, source: ImportSource): Promise<Set<string> | null> {
  if (source !== "curseforge") return null;
  const owned = await fetchCfAuthorProjects(await verifiedCfAuthorId(deps, userId, false), deps.curseforgeApiKey);

  return new Set(owned.map((p) => p.id.toString()));
}

function toNewProject(p: ImportedProject, userId: string, source: ImportSource, addExternalLink: boolean): NewProject {
  const links = addExternalLink && p.websiteUrl ? [{ title: source === "modrinth" ? "Modrinth" : "CurseForge", url: p.websiteUrl }] : [];
  const id = createId();

  return {
    post: { id, authorId: userId, kind: "project", slug: p.slug, title: p.name, body: p.description || "", bodyFormat: "markdown", visibility: "draft" },
    project: {
      id, type: p.type, license: p.license || "All Rights Reserved",
      sourceUrl: p.sourceUrl || null, issueTrackerUrl: p.issueTrackerUrl || null, links: JSON.stringify(links), iconUrl: p.iconUrl || null,
      modrinthId: source === "modrinth" ? p.id : null, curseforgeId: source === "curseforge" ? p.id : null,
    },
  };
}

async function buildNewProjects(deps: ImportDeps, userId: string, selected: ImportedProject[], source: ImportSource, addExternalLink: boolean, allowed: Set<string> | null) {
  const rows: NewProject[] = [];
  for (const p of selected) {
    if (await findProjectPostBySlug(deps.db, p.slug)) continue;
    if (allowed && !allowed.has(p.id)) {
      console.warn(`[import] Skipped CF project ${p.id} (${p.slug}): not owned by verified author for user ${userId}`);
      continue;
    }
    rows.push(toNewProject(p, userId, source, addExternalLink));
  }

  return rows;
}

export async function importProjects(deps: ImportDeps, userId: string, selected: ImportedProject[], source: ImportSource, addExternalLink = true) {
  if (!selected.length) return { success: true, importedCount: 0 };

  let allowed: Set<string> | null;
  try {
    allowed = await allowedCfIds(deps, userId, source);
  } catch (err) {
    // 所有確認が未完了のときだけ結果として返す。通信の失敗などはそのまま伝える
    if (isImportError(err)) return { success: false, error: err.message };
    throw err;
  }

  const rows = await buildNewProjects(deps, userId, selected, source, addExternalLink, allowed);
  if (rows.length === 0) return { success: true, importedCount: 0 };

  // posts を先に全件入れてから projects を入れる。逆順だと外部キー（projects.id -> posts.id）に違反する
  const { db } = deps;
  await db.batch([
    ...chunkRows(rows.map((n) => n.post), POST_INSERT_COLUMNS).map((chunk) => db.insert(posts).values(chunk)),
    ...chunkRows(rows.map((n) => n.project), PROJECT_INSERT_COLUMNS).map((chunk) => db.insert(projects).values(chunk)),
  ] as unknown as Parameters<typeof db.batch>[0]);

  return { success: true, importedCount: rows.length };
}
