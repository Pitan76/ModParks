"use client";

import Container from "@mui/material/Container";
import Alert from "@mui/material/Alert";
import { useLocale, useTranslations } from "next-intl";
import type { IdeaDetailData, IdeaDetailResult } from "@modparks/core/pages/public/ideaDetail";
import { COMMENTS_PAGE_SIZE } from "@modparks/core/pages/public/ideaDetailParams";
import { useAppData } from "@/lib/http/useAppData";
import { useLocationSearch } from "@/lib/hooks/useLocationSearch";
import { useLocationSegment } from "@/lib/hooks/useLocationSegment";
import PageLoading from "@/components/ui/PageLoading";
import IdeaDetailView from "./IdeaDetailView";

/** URL の commentsLimit。壊れた値や既定より小さい値は既定に倒す */
const readCommentsLimit = (value: string | null) => Math.max(Number.parseInt(value ?? "", 10) || COMMENTS_PAGE_SIZE, COMMENTS_PAGE_SIZE);

/**
 * アイデアのページを出す。既定のコメント件数ならビルド時の結果（initial）をそのまま出し、
 * 「もっと見る」（?commentsLimit）と HTML の無いページ（initial なし：下書き・非公開・ビルド後の新規）は API から取る。
 */
export default function IdeaDetailClient({ initial }: { initial: IdeaDetailData | null }) {
  const t = useTranslations("Idea");
  const locale = useLocale();
  const id = useLocationSegment("ideas");
  const commentsLimit = readCommentsLimit(useLocationSearch().get("commentsLimit"));
  const needFetch = !initial || commentsLimit > COMMENTS_PAGE_SIZE;
  const path = needFetch && id ? `/api/app/public/ideas/${encodeURIComponent(id)}?locale=${locale}&commentsLimit=${commentsLimit}` : null;
  const state = useAppData<IdeaDetailResult>(path);

  if (initial && (!needFetch || state.status === "loading")) {
    // 追加分の読み込み中は、ビルド時の内容を出したままにして画面が空になるのを避ける
    return <IdeaDetailView data={initial} id={initial.ideaData.slug ?? initial.ideaData.id} locale={locale} commentsLimit={COMMENTS_PAGE_SIZE} />;
  }
  if (state.status === "loading") return <PageLoading />;
  if (state.status === "error" || state.data.status !== "ok" || !id) {
    return <Container maxWidth="md" sx={{ py: 3 }}><Alert severity="warning">{t("notFound")}</Alert></Container>;
  }
  return <IdeaDetailView data={state.data.data} id={id} locale={locale} commentsLimit={commentsLimit} />;
}
