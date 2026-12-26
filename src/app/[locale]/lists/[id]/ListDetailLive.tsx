"use client";

import Container from "@mui/material/Container";
import Alert from "@mui/material/Alert";
import { useTranslations } from "next-intl";
import type { ListDetailData } from "@modparks/core/pages/public/listDetail";
import { RefreshDataProvider } from "@/lib/http/refreshData";
import { useLiveDetail } from "@/components/viewer/useLiveDetail";
import ListDetailView from "./ListDetailView";

/** 書き出した HTML のリスト詳細。ビルド後の更新（項目の増減を含む）・削除・非公開化に追従する（useLiveDetail） */
export default function ListDetailLive({ data: initial, locale }: { data: ListDetailData; locale: string }) {
  const t = useTranslations("List");
  const { collection } = initial;
  const { data, freshness, refresh, gone } = useLiveDetail(initial, collection.updatedAt,
    `/api/app/public/lists/${encodeURIComponent(collection.id)}?locale=${locale}`);

  if (gone) return <Container maxWidth="lg" sx={{ py: 3 }}><Alert severity="warning">{t("notFound")}</Alert></Container>;
  return <RefreshDataProvider value={refresh}><ListDetailView data={data} freshness={freshness} /></RefreshDataProvider>;
}
