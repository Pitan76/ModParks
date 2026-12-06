"use client";

import { useState, type ReactNode } from "react";
import Container from "@mui/material/Container";
import Alert from "@mui/material/Alert";
import { useTranslations } from "next-intl";
import type { ProjectDetailData, ProjectDetailResult } from "@modparks/core/pages/public/projectDetail";
import { useAppData } from "@/lib/http/useAppData";
import ProjectDetailView from "./ProjectDetailView";

/**
 * 書き出した HTML のプロジェクト詳細。ビルド後に更新されていれば API から最新の本文を取って差し替え、
 * 削除・非公開化されていれば本文を隠す。再ビルドは間隔を空けてまとめるため、その間も閲覧者には最新を見せる。
 */
export default function ProjectDetailLive({ data, locale, recipesContent, sidebarAd }: {
  data: ProjectDetailData;
  locale: string;
  recipesContent?: ReactNode;
  sidebarAd?: ReactNode;
}) {
  const t = useTranslations("Project");
  const [refreshPath, setRefreshPath] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const latest = useAppData<ProjectDetailResult>(refreshPath);

  const slug = data.project.slug;
  const freshness = {
    builtAt: new Date(data.project.updatedAt).getTime(),
    onOutdated: () => setRefreshPath(`/api/app/public/projects/${encodeURIComponent(slug)}?locale=${locale}`),
    onGone: () => setGone(true),
  };

  if (gone || (latest.status === "ready" && latest.data.status === "notFound")) {
    return <Container maxWidth="lg" sx={{ py: 3 }}><Alert severity="warning">{t("notFound")}</Alert></Container>;
  }
  const current = latest.status === "ready" && latest.data.status === "ok" ? latest.data.data : data;
  return <ProjectDetailView data={current} locale={locale} recipesContent={recipesContent} sidebarAd={sidebarAd} freshness={freshness} />;
}
