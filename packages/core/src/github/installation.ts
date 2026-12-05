import { and, eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { githubInstallations } from "@modparks/core/db/schema";
import { createInstallationToken, type GithubAppConfig } from "@modparks/core/github/app";

/**
 * GitHub App のインストールとログイン中ユーザーの紐づけ。
 * この紐づけが「他人のインストールを使って非公開リポジトリを読む」ことを防ぐ唯一の関門になる。
 */

/** 自分の紐づけだけを消す。削除済みの installation ではトークンを発行できないので、検証せずに処理する */
export async function unlinkInstallation(db: Database, userId: string, installationId: number): Promise<void> {
  await db.delete(githubInstallations).where(and(eq(githubInstallations.id, installationId), eq(githubInstallations.userId, userId))).run();
}

/**
 * installation_id は URL パラメータで渡ってくるだけなので、そのまま信用しない。
 * App の資格情報で実際にトークンを発行できるかを確かめ、所有アカウント名を得てから紐づける。
 */
export async function linkInstallation(db: Database, app: GithubAppConfig, userId: string, installationId: number): Promise<void> {
  const token = await createInstallationToken(app, installationId);
  const res = await fetch("https://api.github.com/installation/repositories?per_page=1", {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "ModParks/1.0", "X-GitHub-Api-Version": "2022-11-28", Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Installation verification failed. Status: ${res.status}`);

  const data = (await res.json()) as { repositories?: { owner?: { login?: string } }[] };
  const accountLogin = data.repositories?.[0]?.owner?.login ?? "";
  await db.insert(githubInstallations).values({ id: installationId, userId, accountLogin })
    .onConflictDoUpdate({ target: githubInstallations.id, set: { userId, accountLogin } }).run();
}
