import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getDatabase } from "@/lib/db";
import { getProjectBySlug } from "@modparks/core/queries/projectQuery";
import { isListedVisibility } from "@modparks/core/pages/public/projectDetail";
import { getVersionById, loadVersionDetail } from "@modparks/core/pages/public/versionDetail";
import { canonicalUrl, seoAlternates } from "@/lib/seo/canonical";
import VersionDetailLive from "./VersionDetailLive";
import VersionDetailShell from "./VersionDetailShell";
import { listedVersionPaths } from "@modparks/core/pages/public/staticPaths";

/** HTML の無いバージョンのページ用の空の画面を書き出すパス。Worker は未生成のバージョンのパスをここへ振り分ける */
const SHELL_ID = "_";

interface VersionDetailPageProps {
  params: Promise<{ locale: string; slug: string; versionId: string }>;
}

/** 公開・限定公開のプロジェクトのバージョンと、HTML の無いページ用の空の画面（/projects/_/versions/_） */
export async function generateStaticParams() {
  const paths = await listedVersionPaths(await getDatabase());
  return [...paths, { slug: SHELL_ID, versionId: SHELL_ID }];
}

export async function generateMetadata({ params }: VersionDetailPageProps) {
  const { locale, slug, versionId } = await params;
  const db = await getDatabase();
  const [project, version] = await Promise.all([getProjectBySlug(db, slug), getVersionById(db, versionId)]);

  // 下書き・非公開は誰が見てもメタ情報を出さない（本文は作者にだけ出す）
  if (!project || !version || !isListedVisibility(project.visibility)) {
    return { title: "Not Found", robots: { index: false, follow: false } };
  }

  const title = `${project.title} v${version.versionNumber}`;
  const description = version.changelog || `Download ${project.title} version ${version.versionNumber}`;
  const path = `/projects/${project.slug}/versions/${version.id}`;
  const url = canonicalUrl(path, locale);

  return {
    title,
    description,
    robots: project.visibility === "public" ? undefined : { index: false, follow: true },
    alternates: seoAlternates(path, locale),
    openGraph: {
      title,
      description,
      type: "article",
      url,
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export default async function VersionDetailPage({ params }: VersionDetailPageProps) {
  const { locale, slug, versionId } = await params;
  setRequestLocale(locale);
  if (versionId === SHELL_ID) return <VersionDetailShell />;

  const data = await loadVersionDetail(await getDatabase(), slug, versionId);
  if (!data) notFound();
  // 下書き・非公開のプロジェクトは HTML に焼き込まず、編集できる人にだけブラウザが API から出す
  if (!isListedVisibility(data.project.visibility)) return <VersionDetailShell />;
  return <VersionDetailLive data={data} locale={locale} />;
}
