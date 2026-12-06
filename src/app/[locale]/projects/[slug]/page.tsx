import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";
import { getDatabase } from "@/lib/db";
import { getProjectBySlug } from "@modparks/core/queries/projectQuery";
import { isListedVisibility, loadProjectDetail } from "@modparks/core/pages/public/projectDetail";
import { buildProjectDetailMetadata } from "@/lib/seo/projectDetailMetadata";
import ProjectRecipes from "@/components/project/ProjectRecipes";
import { toPlainDescription } from "@modparks/core/utils/plainText";
import AdSlot from "@/components/ads/AdSlot";
import { SITE_URL } from "@modparks/core/config";
import JsonLd from "@/components/seo/JsonLd";
import { breadcrumbSchema, projectSchema } from "@/lib/seo/schema";
import { redirect } from "@/lib/i18n/routing";
import ProjectDetailLive from "./ProjectDetailLive";
import ProjectDetailShell from "./ProjectDetailShell";
import { listedProjectSlugs } from "@modparks/core/pages/public/staticPaths";

/** HTML の無い詳細ページ用の空の画面を書き出すパス。Worker は未生成の /projects/* をここへ振り分ける */
const SHELL_SLUG = "_";

interface ProjectDetailPageProps {
  params: Promise<{ locale: string; slug: string }>;
}

/** 公開・限定公開のプロジェクトと、HTML の無いページ用の空の画面 */
export async function generateStaticParams() {
  const slugs = await listedProjectSlugs(await getDatabase());
  return [...slugs, SHELL_SLUG].map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: ProjectDetailPageProps) {
  const db = await getDatabase();
  const { locale, slug } = await params;
  return buildProjectDetailMetadata(db, { locale, slug });
}

export default async function ProjectDetailPage({ params }: ProjectDetailPageProps) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (slug === SHELL_SLUG) return <ProjectDetailShell />;

  const db = await getDatabase();
  const project = await getProjectBySlug(db, slug);
  if (!project) notFound();
  if (project.redirectSlug) redirect({ href: `/projects/${project.redirectSlug}`, locale: locale });

  // 下書き・非公開は HTML に焼き込まず、ブラウザが API から取る（編集できる人かどうかは API が判定する）
  if (!isListedVisibility(project.visibility)) return <ProjectDetailShell />;

  const data = await loadProjectDetail(db, project, locale);
  const p = project;
  const t = await getTranslations("Project");

  // unlisted はメタデータ側で noindex にしているため構造化データも出さない
  const structuredData = p.visibility === "public"
    ? [
        projectSchema({
          slug: p.slug,
          title: p.title,
          description: toPlainDescription(p.body).slice(0, 300),
          imageUrl: p.iconUrl || SITE_URL + "/icon-512.png",
          authorName: p.author?.displayName || p.author?.username,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
        }, locale),
        breadcrumbSchema([
          { name: t("explore.title"), path: "/projects" },
          { name: p.title, path: `/projects/${p.slug}` },
        ], locale),
      ]
    : null;

  return (
    <>
      {structuredData && <JsonLd data={structuredData} />}
      <ProjectDetailLive
        data={data}
        locale={locale}
        recipesContent={<ProjectRecipes projectId={p.id} projectSlug={p.slug} namespaces={p.recipeNamespaces} settings={p.recipeSettings} />}
        sidebarAd={<AdSlot slot="project-sidebar" minHeight={250} />}
      />
    </>
  );
}
