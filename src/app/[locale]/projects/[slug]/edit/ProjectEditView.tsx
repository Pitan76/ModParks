"use client";

import { useEffect } from "react";
import Alert from "@mui/material/Alert";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { useLocationSegment } from "@/lib/hooks/useLocationSegment";
import { useLocale, useTranslations } from "next-intl";
import type { UserPageData as Data } from "@modparks/core/pages/user";
import { useRouter } from "@/lib/i18n/routing";
import Breadcrumb from "@/components/ui/Breadcrumb";
import PageLoading from "@/components/ui/PageLoading";
import UserPageData from "@/components/pages/UserPageData";
import ProjectEditForm from "@/components/project/ProjectEditForm";
import ProjectDescriptionForm from "@/components/project/ProjectDescriptionForm";
import ProjectMembersManager from "@/components/project/ProjectMembersManager";
import ProjectOwnershipTransfer from "@/components/project/ProjectOwnershipTransfer";
import ProjectVersionsManager from "@/components/project/ProjectVersionsManager";
import ProjectMediaManager from "@/components/project/ProjectMediaManager";
import ProjectEditClient from "@/components/project/ProjectEditClient";
import ProjectDependenciesManager from "@/components/project/ProjectDependenciesManager";

type EditData = Data<"projectEdit">;
type Editable = Extract<EditData, { status: "ok" }>;

/** 表示データはブラウザが API から取る（ページは静的に書き出す）。slug は URL のパスから読む */
export default function ProjectEditView() {
  // 未生成の値は空の画面（_）で返るため、ルートの params ではなく実際の URL から読む
  const slug = useLocationSegment("projects");
  if (!slug) return <PageLoading />;
  return (
    <Container maxWidth="md" sx={{ pt: 1, pb: 3 }}>
      <UserPageData page="projectEdit" params={{ slug }}>
        {(d) => (d.status === "ok" ? <EditBody data={d} /> : <NotEditable data={d} slug={slug} />)}
      </UserPageData>
    </Container>
  );
}

/** 旧 slug なら新しい編集画面へ、権限が無ければプロジェクトのページへ移す */
function NotEditable({ data, slug }: { data: Exclude<EditData, Editable>; slug: string }) {
  const t = useTranslations("Project");
  const router = useRouter();
  useEffect(() => {
    if (data.status === "redirect") router.replace(`/projects/${data.slug}/edit${location.search}`);
    if (data.status === "forbidden") router.replace(`/projects/${slug}`);
  }, [data, slug, router]);
  if (data.status === "notFound") return <Alert severity="warning">{t("notFound")}</Alert>;
  return <PageLoading />;
}

function EditBody({ data }: { data: Editable }) {
  const t = useTranslations("Project");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const { project, members, isOwner, userId, projectVersions, dependencies, media, uploadContext, availableTags } = data;
  return (
    <>
      <Breadcrumb items={[
        { label: tCommon("projects"), href: "/projects" },
        { label: project.title, href: `/projects/${project.slug}` },
        { label: t("manage") },
      ]} />
      <Typography variant="h4" component="h1" sx={{ fontWeight: 800, mb: 1 }}>{t("managePage.title", { name: project.title })}</Typography>
      <ProjectEditClient
        isOwner={isOwner}
        basicInfoForm={<ProjectEditForm project={project} availableTags={availableTags} />}
        descriptionForm={<ProjectDescriptionForm project={project} />}
        versionsManager={<ProjectVersionsManager versions={projectVersions} githubRepo={project.githubRepo} uploadContext={uploadContext} />}
        mediaManager={<ProjectMediaManager projectId={project.id} projectSlug={project.slug} media={media} />}
        membersManager={<ProjectMembersManager projectId={project.id} members={members} isOwner={isOwner} currentUserId={userId} />}
        dependenciesManager={<ProjectDependenciesManager projectId={project.id} dependencies={dependencies} availablePlatforms={uploadContext.availablePlatforms} />}
        projectId={project.id}
        projectSlug={project.slug}
        recipeNamespaces={project.recipeNamespaces}
        recipeSettings={project.recipeSettings}
        locale={locale}
        ownershipTransfer={<ProjectOwnershipTransfer projectId={project.id} />}
      />
    </>
  );
}
