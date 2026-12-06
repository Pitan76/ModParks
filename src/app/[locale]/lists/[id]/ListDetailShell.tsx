"use client";

import Container from "@mui/material/Container";
import Alert from "@mui/material/Alert";
import { useLocale, useTranslations } from "next-intl";
import type { ListDetailResult } from "@modparks/core/pages/public/listDetail";
import { useAppData } from "@/lib/http/useAppData";
import { useLocationSegment } from "@/lib/hooks/useLocationSegment";
import PageLoading from "@/components/ui/PageLoading";
import ListDetailView from "./ListDetailView";

/**
 * HTML の無いリストのページ（非公開・ビルド後の新規）を、API から本文を取って描く。
 * 非公開を HTML に焼き込まないため、所有者かどうかは API が判定する。
 */
export default function ListDetailShell() {
  const t = useTranslations("List");
  const locale = useLocale();
  const id = useLocationSegment("lists");
  const path = id ? `/api/app/public/lists/${encodeURIComponent(id)}?locale=${locale}` : null;
  const state = useAppData<ListDetailResult>(path);

  if (state.status === "loading") return <PageLoading />;
  if (state.status === "error" || state.data.status !== "ok") {
    return <Container maxWidth="lg" sx={{ py: 3 }}><Alert severity="warning">{t("notFound")}</Alert></Container>;
  }
  return <ListDetailView data={state.data.data} locale={locale} />;
}
