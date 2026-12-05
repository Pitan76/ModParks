import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { posts, projects } from "@modparks/core/db/schema";
import { toProjectPost } from "@modparks/core/queries/postRow";
import { fetchGithubReleases, normalizeGithubRepo, type GithubRelease } from "@modparks/core/utils/github";
import { getRepoAccessToken } from "@modparks/core/github/repoAccess";
import { importGithubReleaseSystem, type GithubImportDeps } from "@modparks/core/versions/githubImport";

/**
 * GitHub の release Webhook による自動取り込み。
 *
 * 署名検証は「できるときだけ」行う。GitHub App 経由の配信は ModParks の単一のシークレットで署名されるため検証できる。
 * 利用者がリポジトリ側に個別登録した従来の Webhook は運営のシークレットを知らないので署名が付かない
 * （検証するには全オーナーに同じ値を配る必要があり、配った時点でシークレットとして成立しなくなる）。
 * 偽造ペイロードが送られても、取り込む内容は GitHub API から取り直すため改竄はできない。
 * 残るリスクは同期処理の誘発なので、呼び出し側でリポジトリ単位のレート制限をかける。
 */

/** 時間差から内容を推測されないよう、長さと内容を一定時間で比較する */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** x-hub-signature-256 を検証する */
export async function verifyGithubSignature(rawBody: string, signature: string, secret: string): Promise<boolean> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const expected = "sha256=" + [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return timingSafeEqual(expected, signature);
}

/** 連携しているプロジェクト。複数が同じリポジトリを参照していればすべて同期する */
export async function findLinkedProjects(db: Database, repositoryFullName: string) {
  const rows = await db.select({ post: posts, project: projects }).from(projects)
    .innerJoin(posts, eq(posts.id, projects.id)).where(eq(projects.githubRepo, repositoryFullName)).all();
  return rows.map(({ post, project }) => toProjectPost({ posts: post, projects: project }));
}

/**
 * GitHub API の呼び出しを減らすため、Release を 1 回だけ取得して共有する。
 * 非公開リポジトリでは未認証の取得が失敗するので、その場合は undefined を返してプロジェクトごとに取得させる。
 */
async function prefetchRelease(repositoryFullName: string, releaseId: number, serverToken: string | undefined): Promise<GithubRelease | undefined> {
  const repo = normalizeGithubRepo(repositoryFullName);
  if (!repo) return undefined;
  try {
    const all = await fetchGithubReleases(repo, undefined, serverToken);
    return all.find((r) => r.id === releaseId);
  } catch (err) {
    console.error("Failed to prefetch release:", err);
    return undefined;
  }
}

/** 連携している全プロジェクトへ取り込む。一部が失敗しても他は続ける（失敗はログに残す） */
export async function syncReleaseToProjects(db: Database, deps: GithubImportDeps, repositoryFullName: string, releaseId: number): Promise<number> {
  const projectList = await findLinkedProjects(db, repositoryFullName);
  if (projectList.length === 0) return 0;

  const prefetched = await prefetchRelease(repositoryFullName, releaseId, deps.github.serverToken);
  const results = await Promise.allSettled(projectList.map(async (project) => {
    const repoToken = prefetched ? undefined : await getRepoAccessToken(db, deps.github.app, project.authorId, repositoryFullName);
    return importGithubReleaseSystem(deps, project, releaseId, prefetched, repoToken);
  }));

  const failed = results.some((r) => r.status === "rejected" || (r.status === "fulfilled" && "error" in r.value));
  if (failed) console.error("Some webhooks failed", results);
  return projectList.length;
}
