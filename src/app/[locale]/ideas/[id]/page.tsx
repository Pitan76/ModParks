import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { canonicalUrl, seoAlternates } from "@/lib/seo/canonical";
import { getDatabase } from "@/lib/db";
import { isListedVisibility } from "@modparks/core/pages/public/projectDetail";
import { loadIdeaDetail } from "@modparks/core/pages/public/ideaDetail";
import { getIdeaMeta } from "./ideaMeta";
import IdeaDetailView from "./IdeaDetailView";
import IdeaDetailShell from "./IdeaDetailShell";

/** HTML の無いアイデアのページ用の空の画面を書き出すパス。Worker は未生成の /ideas/* をここへ振り分ける */
const SHELL_ID = "_";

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

const COMMENTS_PAGE_SIZE = 20;

interface IdeaDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ commentsLimit?: string }>;
}

export default async function IdeaDetailPage({ params, searchParams }: IdeaDetailPageProps) {
  const { id, locale } = await params;
  const { commentsLimit: commentsLimitStr } = await searchParams;
  setRequestLocale(locale);
  const commentsLimit = Math.max(parseInt(commentsLimitStr as string) || COMMENTS_PAGE_SIZE, COMMENTS_PAGE_SIZE);
  if (id === SHELL_ID) return <IdeaDetailShell commentsLimit={commentsLimit} />;

  const data = await loadIdeaDetail(await getDatabase(), id, { commentsLimit, locale });
  if (!data) notFound();
  // 下書き・非公開は HTML に焼き込まず、ブラウザが API から取る（見てよい人かどうかは API が判定する）
  if (!isListedVisibility(data.ideaData.visibility ?? "public")) return <IdeaDetailShell commentsLimit={commentsLimit} />;

  return <IdeaDetailView data={data} id={id} locale={locale} commentsLimit={commentsLimit} />;
}
