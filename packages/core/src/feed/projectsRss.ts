import type { Database } from "@modparks/core/db/client";
import { listProjectPosts } from "@modparks/core/queries/postList";
import { SITE_URL } from "@modparks/core/config";

/** XML の本文に置く文字列のエスケープ。CDATA に入れない値（作者名）に使う */
const escapeXml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** 新着・更新プロジェクトの RSS（/feed.xml）。RSS リーダーが定期的に読むため、配信側で共有キャッシュする */
export async function buildProjectsRss(db: Database): Promise<string> {
  const latestProjects = await listProjectPosts(db, { limit: 20 });

  const itemsXml = latestProjects.map(project => {
    const authorName = project.author.displayName || project.author.username || "Unknown";
    const projectUrl = `${SITE_URL}/projects/${project.slug}`;
    const pubDate = new Date(project.updatedAt ?? project.createdAt).toUTCString();

    return `
    <item>
      <title><![CDATA[${project.title}]]></title>
      <link>${projectUrl}</link>
      <guid isPermaLink="true">${projectUrl}</guid>
      <pubDate>${pubDate}</pubDate>
      <description><![CDATA[${project.body}]]></description>
      <author>${escapeXml(authorName)}</author>
    </item>`;
  }).join("");

  const rssFeed = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>ModParks</title>
    <link>${SITE_URL}</link>
    <description>Minecraft Java Edition向けのMOD/プラグイン配布プラットフォーム、新着および更新されたプロジェクト</description>
    <language>ja</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />
    ${itemsXml}
  </channel>
</rss>`;

  return rssFeed;
}
