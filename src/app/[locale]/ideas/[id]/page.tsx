import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { canonicalUrl, seoAlternates } from "@/lib/seo/canonical";
import { getDatabase } from "@/lib/db";
import { isListedVisibility } from "@modparks/core/pages/public/projectDetail";
import { loadIdeaDetail } from "@modparks/core/pages/public/ideaDetail";
import { getIdeaMeta } from "./ideaMeta";
import { COMMENTS_PAGE_SIZE } from "@modparks/core/pages/public/ideaDetailParams";
import IdeaDetailClient from "./IdeaDetailClient";
import { listedIdeaSlugs } from "@modparks/core/pages/public/staticPaths";

/** HTML の無いアイデアのページ用の空の画面を書き出すパス。Worker は未生成の /ideas/* をここへ振り分ける */
const SHELL_ID = "_";

/** 公開・限定公開のアイデアと、HTML の無いページ用の空の画面 */
export async function generateStaticParams() {
  const ids = await listedIdeaSlugs(await getDatabase());
  return [...ids, SHELL_ID].map((id) => ({ id }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { id, locale } = await params;
  const idea = await getIdeaMeta(id);
  if (!idea) return { title: "Not Found", robots: { index: false, follow: false } };

  // 下書き・非公開は誰が見てもメタ情報を出さない（ページの HTML を閲覧者で変えないため）
  if (idea.visibility !== "public" && idea.visibility !== "unlisted") return { title: "Not Found", robots: { index: false, follow: false } };

  const title = idea.title;
  const description = idea.content.length > 150 ? idea.content.substring(0, 150) + "..." : idea.content;
  const path = `/ideas/${id}`;
  const url = canonicalUrl(path, locale);

  return {
    title,
    description,
    robots: idea.visibility === "public" ? undefined : { index: false, follow: true },
    openGraph: { title, description, type: "article", url },
    twitter: { card: "summary", title, description },
    alternates: seoAlternates(path, locale),
  };
}

interface IdeaDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
}

export default async function IdeaDetailPage({ params }: IdeaDetailPageProps) {
  const { id, locale } = await params;
  setRequestLocale(locale);
  if (id === SHELL_ID) return <IdeaDetailClient initial={null} />;

  // HTML は既定のコメント件数で作る。「もっと見る」はブラウザが API から取り直す
  const data = await loadIdeaDetail(await getDatabase(), id, { commentsLimit: COMMENTS_PAGE_SIZE, locale });
  if (!data) notFound();
  // 下書き・非公開は HTML に焼き込まず、ブラウザが API から取る（見てよい人かどうかは API が判定する）
  if (!isListedVisibility(data.ideaData.visibility ?? "public")) return <IdeaDetailClient initial={null} />;
  return <IdeaDetailClient initial={data} />;
}
