"use client";

import { useState } from "react";
import Container from "@mui/material/Container";
import Alert from "@mui/material/Alert";
import { useLocale, useTranslations } from "next-intl";
import type { IdeaDetailData, IdeaDetailResult } from "@modparks/core/pages/public/ideaDetail";
import { COMMENTS_PAGE_SIZE } from "@modparks/core/pages/public/ideaDetailParams";
import { useAppData } from "@/lib/http/useAppData";
import { RefreshDataProvider } from "@/lib/http/refreshData";
import { useLiveDetail } from "@/components/viewer/useLiveDetail";
import { useLocationSearch } from "@/lib/hooks/useLocationSearch";
import { useLocationSegment } from "@/lib/hooks/useLocationSegment";
import PageLoading from "@/components/ui/PageLoading";
import IdeaDetailView from "./IdeaDetailView";

/** URL の commentsLimit。壊れた値や既定より小さい値は既定に倒す */
const readCommentsLimit = (value: string | null) => Math.max(Number.parseInt(value ?? "", 10) || COMMENTS_PAGE_SIZE, COMMENTS_PAGE_SIZE);

/**
 * アイデアのページを出す。既定のコメント件数ならビルド時の結果（initial）をそのまま出し、
 * 「もっと見る」（?commentsLimit）と HTML の無いページ（initial なし：下書き・非公開・ビルド後の新規）は API から取る。
 * ビルド時の結果は、ビルド後の更新・削除・非公開化に追従する（useLiveDetail）。
 */
export default function IdeaDetailClient({ initial }: { initial: IdeaDetailData | null }) {
  const t = useTranslations("Idea");
  const locale = useLocale();
  const id = useLocationSegment("ideas");
  const commentsLimit = readCommentsLimit(useLocationSearch().get("commentsLimit"));
  const needFetch = !initial || commentsLimit > COMMENTS_PAGE_SIZE;
  const path = needFetch && id ? `/api/app/public/ideas/${encodeURIComponent(id)}?locale=${locale}&commentsLimit=${commentsLimit}` : null;
  const [version, setVersion] = useState(0);
  const state = useAppData<IdeaDetailResult>(path, version);
  const live = useLiveDetail(initial, initial?.ideaData.updatedAt,
    `/api/app/public/ideas/${encodeURIComponent(id ?? "")}?locale=${locale}&commentsLimit=${COMMENTS_PAGE_SIZE}`);
  const notFound = <Container maxWidth="md" sx={{ py: 3 }}><Alert severity="warning">{t("notFound")}</Alert></Container>;

  if (live.gone) return notFound;
  if (live.data && (!needFetch || state.status === "loading")) {
    // 追加分の読み込み中は、ビルド時の内容を出したままにして画面が空になるのを避ける
    const idea = live.data.ideaData;
    return (
      <RefreshDataProvider value={live.refresh}>
        <IdeaDetailView data={live.data} id={idea.slug ?? idea.id} locale={locale} commentsLimit={COMMENTS_PAGE_SIZE} freshness={live.freshness} />
      </RefreshDataProvider>
    );
  }
  if (state.status === "loading") return <PageLoading />;
  if (state.status === "error" || state.data.status !== "ok" || !id) return notFound;
  return (
    <RefreshDataProvider value={() => setVersion((v) => v + 1)}>
      <IdeaDetailView data={state.data.data} id={id} locale={locale} commentsLimit={commentsLimit} />
    </RefreshDataProvider>
  );
}
