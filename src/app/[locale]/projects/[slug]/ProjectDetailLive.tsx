"use client";

import type { ReactNode } from "react";
import Container from "@mui/material/Container";
import Alert from "@mui/material/Alert";
import { useTranslations } from "next-intl";
import type { ProjectDetailData } from "@modparks/core/pages/public/projectDetail";
import { useLiveDetail } from "@/components/viewer/useLiveDetail";
import ProjectDetailView from "./ProjectDetailView";

/** 書き出した HTML のプロジェクト詳細。ビルド後の更新・削除・非公開化に追従する（useLiveDetail） */
export default function ProjectDetailLive({ data: initial, locale, recipesContent, sidebarAd }: {
  data: ProjectDetailData;
  locale: string;
  recipesContent?: ReactNode;
  sidebarAd?: ReactNode;
}) {
  const t = useTranslations("Project");
  const slug = initial.project.slug;
  const { data, freshness, gone } = useLiveDetail(initial, initial.project.updatedAt,
    `/api/app/public/projects/${encodeURIComponent(slug)}?locale=${locale}`);

  if (gone) return <Container maxWidth="lg" sx={{ py: 3 }}><Alert severity="warning">{t("notFound")}</Alert></Container>;
  return <ProjectDetailView data={data} locale={locale} recipesContent={recipesContent} sidebarAd={sidebarAd} freshness={freshness} />;
}
