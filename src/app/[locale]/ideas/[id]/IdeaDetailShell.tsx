"use client";

import Container from "@mui/material/Container";
import Alert from "@mui/material/Alert";
import { useLocale, useTranslations } from "next-intl";
import type { IdeaDetailResult } from "@modparks/core/pages/public/ideaDetail";
import { useAppData } from "@/lib/http/useAppData";
import { useLocationSegment } from "@/lib/hooks/useLocationSegment";
import PageLoading from "@/components/ui/PageLoading";
import IdeaDetailView from "./IdeaDetailView";

/**
 * HTML の無いアイデアのページ（下書き・非公開・ビルド後の新規）を、API から本文を取って描く。
 * 下書き・非公開を HTML に焼き込まないため、見てよい人かどうかは API が判定する。
 */
export default function IdeaDetailShell({ commentsLimit }: { commentsLimit: number }) {
  const t = useTranslations("Idea");
  const locale = useLocale();
  const id = useLocationSegment("ideas");
  const path = id ? `/api/app/public/ideas/${encodeURIComponent(id)}?locale=${locale}&commentsLimit=${commentsLimit}` : null;
  const state = useAppData<IdeaDetailResult>(path);

  if (state.status === "loading") return <PageLoading />;
  if (state.status === "error" || state.data.status !== "ok" || !id) {
    return <Container maxWidth="md" sx={{ py: 3 }}><Alert severity="warning">{t("notFound")}</Alert></Container>;
  }
  return <IdeaDetailView data={state.data.data} id={id} locale={locale} commentsLimit={commentsLimit} />;
}
