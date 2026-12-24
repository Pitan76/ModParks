import { touchProjects } from "@modparks/core/projects/touch";
import { posts, projects, versions, versionMcVersions, userSettings } from "@modparks/core/db/schema";
import { eq } from "drizzle-orm";
import type { ActionResult } from "@modparks/core/actionResult";
import type { Database } from "@modparks/core/db/client";
import type { ServerErrorTranslator } from "@modparks/core/i18n/serverErrors";
import { batchScope, type BatchViewer } from "@modparks/core/projects/batch";
import { applyMcVersionOperation } from "@modparks/core/externalSync/mcVersionOps";
import { selectVersionTargets } from "@modparks/core/externalSync/versionTargets";

const MODRINTH_API_BASE = "https://api.modrinth.com/v2";
const UA = "ModParks/1.0 (modparks.pitan76.net)";

export type BatchMcVersionResult = {
  successCount: number;
  modrinthUpdated: number;
  modrinthFailed: number;
  modrinthSkipped: number;
};

const parseJsonArray = (raw: string | null): string[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
};

/**
 * ModParks側の特定プロジェクトのバージョン情報を操作する。
 *
 * 対象は {@link selectVersionTargets} で選ぶ（ローダー絞り込みと、ローダーごとの最新の解釈）。
 */
async function modifyModParksVersions(
  db: Database,
  projectId: string,
  operation: "add" | "remove" | "set",
  mcs: string[],
  targetVersions: "all" | "latest",
  targetLoaders: string[]
) {
  const allVersions = await db.select().from(versions).where(eq(versions.projectId, projectId)).all();
  const targetRecs = selectVersionTargets(allVersions, {
    loadersOf: (v) => parseJsonArray(v.loaders),
    publishedAtOf: (v) => new Date(v.createdAt).getTime(),
    platforms: targetLoaders,
    targetVersions,
  });
  if (targetRecs.length === 0) return [];

  const updatedVersionNumbers: string[] = [];

  for (const v of targetRecs) {
    const nextMcArr = applyMcVersionOperation(parseJsonArray(v.mcVersions), operation, mcs);

    await db
      .update(versions)
      .set({ mcVersions: JSON.stringify(nextMcArr) })
      .where(eq(versions.id, v.id))
      .run();

    await db.delete(versionMcVersions).where(eq(versionMcVersions.versionId, v.id)).run();
    if (nextMcArr.length > 0) {
      await db
        .insert(versionMcVersions)
        .values(nextMcArr.map((mc) => ({ versionId: v.id, mcVersion: mc })))
        .run();
    }
    updatedVersionNumbers.push(v.versionNumber);
  }

  await touchProjects(db, [projectId]);

  return updatedVersionNumbers;
}

/**
 * Modrinth側の単一バージョンを更新する
 */
async function updateModrinthVersionRemote(
  apiKey: string,
  versionId: string,
  remoteGameVersions: string[],
  operation: "add" | "remove" | "set",
  mcs: string[]
): Promise<boolean> {
  const nextGameVersions = applyMcVersionOperation(remoteGameVersions, operation, mcs);

  const res = await fetch(`${MODRINTH_API_BASE}/version/${versionId}`, {
    method: "PATCH",
    headers: { Authorization: apiKey, "User-Agent": UA, "Content-Type": "application/json" },
    body: JSON.stringify({ game_versions: nextGameVersions }),
  });
  return res.ok;
}

type ModrinthRemoteVersion = {
  id: string;
  version_number: string;
  game_versions: string[];
  loaders: string[];
  date_published: string;
};

/**
 * Modrinth側の特定プロジェクトのバージョン情報を操作する。
 *
 * 対応関係は versionNumber の文字列一致でしか特定できないが、Modrinth 側で別名が
 * 付いている（例: modparks が "1.0.3-fix.1" で Modrinth が "1.0.3"）ことや、
 * modparks に未登録であることは珍しくない。1 件も一致しない場合に何もしないと
 * 「実行したのに反映されない」ため、その時は Modrinth の一覧から
 * ローダー絞り込みと対象指定（最新/すべて）に従って選び直す。
 */
async function modifyModrinthVersions(
  modrinthProjectId: string,
  apiKey: string,
  operation: "add" | "remove" | "set",
  mcs: string[],
  updatedVersionNumbers: string[],
  targetVersions: "all" | "latest",
  targetLoaders: string[],
) {
  const stats = { updated: 0, failed: 0, skipped: 0 };
  const res = await fetch(`${MODRINTH_API_BASE}/project/${modrinthProjectId}/version`, {
    headers: { Authorization: apiKey, "User-Agent": UA },
  });
  if (!res.ok) {
    stats.failed = Math.max(updatedVersionNumbers.length, 1);
    return stats;
  }

  const remoteVersions = (await res.json()) as ModrinthRemoteVersion[];

  const matched = updatedVersionNumbers
    .map((vNum) => remoteVersions.find((v) => v.version_number === vNum))
    .filter((v): v is ModrinthRemoteVersion => !!v);

  const targets = matched.length > 0
    ? matched
    : selectVersionTargets(remoteVersions, {
        loadersOf: (v) => v.loaders ?? [],
        publishedAtOf: (v) => new Date(v.date_published).getTime(),
        platforms: targetLoaders,
        targetVersions,
      });

  // 一部だけ一致したときの未一致分は対象外として数える。
  // 全く一致しなかった場合は上で選び直しているので対象外は無い
  stats.skipped = matched.length > 0 ? updatedVersionNumbers.length - matched.length : 0;

  for (const remote of targets) {
    const success = await updateModrinthVersionRemote(apiKey, remote.id, remote.game_versions, operation, mcs);
    if (success) stats.updated++;
    else stats.failed++;
  }

  return stats;
}

type McVersionJob = {
  db: Database;
  operation: "add" | "remove" | "set";
  mcs: string[];
  targetVersions: "all" | "latest";
  platforms: { modparks: boolean; modrinth: boolean };
  targetLoaders: string[];
  modrinthApiKey: string | undefined;
};

/** ModParks 側の対象バージョン番号。Modrinth のみ反映する場合も、突き合わせ用に出しておく */
async function localTargetNumbers(job: McVersionJob, projectId: string): Promise<string[]> {
  const localRecs = await job.db.select().from(versions).where(eq(versions.projectId, projectId)).all();

  return selectVersionTargets(localRecs, {
    loadersOf: (v) => parseJsonArray(v.loaders),
    publishedAtOf: (v) => new Date(v.createdAt).getTime(),
    platforms: job.targetLoaders,
    targetVersions: job.targetVersions,
  }).map((v) => v.versionNumber);
}

/** 1 プロジェクト分を処理し、集計（result）へ足し込む */
async function applyToProject(job: McVersionJob, proj: { id: string; modrinthId: string | null }, result: BatchMcVersionResult) {
  let updatedVersionNumbers: string[];
  if (job.platforms.modparks) {
    updatedVersionNumbers = await modifyModParksVersions(job.db, proj.id, job.operation, job.mcs, job.targetVersions, job.targetLoaders);
    if (updatedVersionNumbers.length > 0) result.successCount++;
  } else {
    updatedVersionNumbers = await localTargetNumbers(job, proj.id);
  }

  if (!job.platforms.modrinth || !proj.modrinthId || !job.modrinthApiKey) return;
  const stats = await modifyModrinthVersions(proj.modrinthId, job.modrinthApiKey, job.operation, job.mcs, updatedVersionNumbers, job.targetVersions, job.targetLoaders);
  result.modrinthUpdated += stats.updated;
  result.modrinthFailed += stats.failed;
  result.modrinthSkipped += stats.skipped;
}

/** 操作できるプロジェクトだけを取る。条件は他の一括操作と共通（batchScope） */
async function getManageableProjects(db: Database, viewer: BatchViewer, projectIds: string[]) {
  return db
    .select({ id: posts.id, modrinthId: projects.modrinthId, slug: posts.slug })
    .from(posts)
    .innerJoin(projects, eq(posts.id, projects.id))
    .where(batchScope(viewer, projectIds))
    .all();
}

/**
 * 選択した複数プロジェクトのMCバージョンを一括で追加・削除・設定する。
 * Next の Server Action と modparks-api の両方から呼ぶ
 *
 * @param platforms 反映先（modparks 本体 / Modrinth）
 * @param targetLoaders 対象を絞り込むローダー。空なら全ローダー。
 *                      指定時の targetVersions="latest" はローダーごとの最新を意味する
 */
export async function batchModifyProjectMcVersions(
  db: Database,
  t: ServerErrorTranslator,
  viewer: BatchViewer,
  projectIds: string[],
  operation: "add" | "remove" | "set",
  mcVersions: string[],
  targetVersions: "all" | "latest",
  platforms: { modparks: boolean; modrinth: boolean },
  targetLoaders: string[] = []
): Promise<ActionResult<BatchMcVersionResult>> {
  const mcs = [...new Set(mcVersions.map((mc) => mc.trim()).filter(Boolean))];
  if (mcs.length === 0) return { error: t("version.batch.mcVersionRequired") };
  if (projectIds.length === 0) return { error: t("version.batch.noSelection") };

  const targets = await getManageableProjects(db, viewer, projectIds);
  if (targets.length === 0) return { error: t("common.forbidden") };

  const settings = await db.select().from(userSettings).where(eq(userSettings.userId, viewer.userId)).get();
  const job: McVersionJob = { db, operation, mcs, targetVersions, platforms, targetLoaders, modrinthApiKey: settings?.modrinthApiKey?.trim() };

  const result: BatchMcVersionResult = { successCount: 0, modrinthUpdated: 0, modrinthFailed: 0, modrinthSkipped: 0 };
  for (const proj of targets) await applyToProject(job, proj, result);

  return { success: true, data: result };
}
