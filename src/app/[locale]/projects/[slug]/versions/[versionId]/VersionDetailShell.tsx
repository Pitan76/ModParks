"use client";

import Container from "@mui/material/Container";
import Alert from "@mui/material/Alert";
import { useLocale, useTranslations } from "next-intl";
import type { VersionDetailResult } from "@modparks/core/pages/public/versionDetail";
import { useAppData } from "@/lib/http/useAppData";
import { useLocationSegment } from "@/lib/hooks/useLocationSegment";
import PageLoading from "@/components/ui/PageLoading";
import VersionDetailView from "./VersionDetailView";

/**
 * HTML の無いバージョンのページ（下書き・非公開のプロジェクト・ビルド後の新規）を、API から本文を取って描く。
 * 見てよい人かどうかは API が判定する。
 */
export default function VersionDetailShell() {
  const t = useTranslations("Project");
  const locale = useLocale();
  const slug = useLocationSegment("projects");
  const versionId = useLocationSegment("versions");
  const path = slug && versionId
    ? `/api/app/public/versions/${encodeURIComponent(versionId)}?locale=${locale}&slug=${encodeURIComponent(slug)}`
    : null;
  const state = useAppData<VersionDetailResult>(path);

  if (state.status === "loading") return <PageLoading />;
  if (state.status === "error" || state.data.status !== "ok") {
    return <Container maxWidth="md" sx={{ py: 3 }}><Alert severity="warning">{t("versionNotFound")}</Alert></Container>;
  }
  return <VersionDetailView data={state.data.data} locale={locale} />;
}
