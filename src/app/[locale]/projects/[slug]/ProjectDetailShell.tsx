"use client";

import { useEffect } from "react";
import Container from "@mui/material/Container";
import Alert from "@mui/material/Alert";
import { useLocale, useTranslations } from "next-intl";
import type { ProjectDetailResult } from "@modparks/core/pages/public/projectDetail";
import { useAppData } from "@/lib/http/useAppData";
import { useLocationSegment } from "@/lib/hooks/useLocationSegment";
import { useRouter } from "@/lib/i18n/routing";
import PageLoading from "@/components/ui/PageLoading";
import ProjectDetailView from "./ProjectDetailView";

/**
 * HTML の無い詳細ページ（下書き・非公開・ビルド後の新規）を、API から本文を取って描く。
 * 下書き・非公開を HTML に焼き込まないため、編集できる人かどうかは API が判定する。
 */
export default function ProjectDetailShell() {
  const t = useTranslations("Project");
  const locale = useLocale();
  const router = useRouter();
  const slug = useLocationSegment("projects");
  const path = slug ? `/api/app/public/projects/${encodeURIComponent(slug)}?locale=${locale}` : null;
  const state = useAppData<ProjectDetailResult>(path);
  const redirectSlug = state.status === "ready" && state.data.status === "redirect" ? state.data.slug : null;

  useEffect(() => {
    if (redirectSlug) router.replace(`/projects/${redirectSlug}`);
  }, [redirectSlug, router]);

  if (state.status === "loading" || redirectSlug) return <PageLoading />;
  if (state.status === "error" || state.data.status !== "ok") {
    return <Container maxWidth="lg" sx={{ py: 3 }}><Alert severity="warning">{t("notFound")}</Alert></Container>;
  }
  return <ProjectDetailView data={state.data.data} locale={locale} />;
}
