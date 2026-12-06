import { and, count, desc, eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { comments, ideas, posts, projects, userProfiles, users } from "@modparks/core/db/schema";
import { readAppSettings } from "@modparks/core/config/readSettings";
import { getFavoriteProjects } from "@modparks/core/queries/favorites";
import { getUserProjectStats } from "@modparks/core/queries/projectQuery";
import { toIdeaPost, toProjectPost } from "@modparks/core/queries/postRow";
import { getDownloadTrend, getProjectDownloadSeries, getRewardTrend } from "@modparks/core/queries/dashboardMetrics";
import type { UserPageContext } from "./context";
import { OTHER_PROJECTS_SERIES } from "./series";

/** 粒度の切替をクライアントで完結させるため、最長期間ぶんをまとめて取る */
const TREND_DAYS = 365;
const REWARD_MONTHS = 12;
const RECENT_LIMIT = 5;

const ownProjectComments = (userId: string) => and(eq(posts.kind, "project"), eq(posts.authorId, userId));

async function latestComments(db: Database, userId: string) {
  const rows = await db
    .select({
      id: comments.id, content: comments.content, createdAt: comments.createdAt,
      projectName: posts.title, projectSlug: posts.slug,
      authorName: userProfiles.displayName, authorUsername: userProfiles.username,
    })
    .from(comments)
    .innerJoin(posts, eq(comments.postId, posts.id))
    .innerJoin(users, eq(comments.authorId, users.id))
    .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(ownProjectComments(userId))
    .orderBy(desc(comments.createdAt))
    .limit(RECENT_LIMIT);
  return rows;
}

async function recentPosts(db: Database, userId: string) {
  const [projectRows, ideaRows] = await Promise.all([
    db.select({ posts, projects }).from(posts).innerJoin(projects, eq(projects.id, posts.id))
      .where(and(eq(posts.kind, "project"), eq(posts.authorId, userId)))
      .orderBy(desc(posts.updatedAt)).limit(RECENT_LIMIT).all(),
    db.select({ posts, ideas }).from(posts).innerJoin(ideas, eq(ideas.id, posts.id))
      .where(and(eq(posts.kind, "idea"), eq(posts.authorId, userId)))
      .orderBy(desc(posts.createdAt)).limit(RECENT_LIMIT).all(),
  ]);
  return { recentProjects: projectRows.map(toProjectPost), myIdeas: ideaRows.map(toIdeaPost) };
}

async function charts(db: Database, userId: string, settingsKv: KVNamespace) {
  const [trend, projectSeries, rewards, settings] = await Promise.all([
    getDownloadTrend(db, userId, TREND_DAYS),
    getProjectDownloadSeries(db, userId, TREND_DAYS, RECENT_LIMIT, OTHER_PROJECTS_SERIES),
    getRewardTrend(db, userId, REWARD_MONTHS),
    readAppSettings(settingsKv),
  ]);
  return { trend, projectSeries, rewards, rewardMonths: REWARD_MONTHS, creatorRewardEnabled: settings.creatorRewardEnabled };
}

/** ダッシュボードの統計・グラフ・最近の投稿とコメント */
export async function dashboardPage({ db, userId, query, settingsKv }: UserPageContext) {
  const locale = query.get("locale") ?? undefined;
  const [stats, favorites, commentCount, latest, recent, chartData] = await Promise.all([
    getUserProjectStats(db, userId),
    getFavoriteProjects(db, userId, locale),
    db.select({ value: count() }).from(comments).innerJoin(posts, eq(comments.postId, posts.id)).where(ownProjectComments(userId)).get(),
    latestComments(db, userId),
    recentPosts(db, userId),
    charts(db, userId, settingsKv),
  ]);
  return {
    stats, favoriteCount: favorites.length, topFavorites: favorites.slice(0, RECENT_LIMIT),
    totalComments: commentCount?.value ?? 0, latestComments: latest, ...recent, charts: chartData,
  };
}
