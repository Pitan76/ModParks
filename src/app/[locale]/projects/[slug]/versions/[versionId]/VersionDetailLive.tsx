"use client";

import Container from "@mui/material/Container";
import Alert from "@mui/material/Alert";
import { useTranslations } from "next-intl";
import type { VersionDetailData } from "@modparks/core/pages/public/versionDetail";
import { useLiveDetail } from "@/components/viewer/useLiveDetail";
import VersionDetailView from "./VersionDetailView";

/**
 * 書き出した HTML のバージョン詳細。ビルド後の更新・削除・非公開化に追従する（useLiveDetail）。
 * バージョンの追加・編集でプロジェクトの更新日時が進むので、それと比べる。
 */
export default function VersionDetailLive({ data: initial, locale }: { data: VersionDetailData; locale: string }) {
  const t = useTranslations("Project");
  const { project, version } = initial;
  const { data, freshness, gone } = useLiveDetail(initial, project.updatedAt,
    `/api/app/public/versions/${encodeURIComponent(version.id)}?locale=${locale}&slug=${encodeURIComponent(project.slug)}`);

  if (gone) return <Container maxWidth="md" sx={{ py: 3 }}><Alert severity="warning">{t("versionNotFound")}</Alert></Container>;
  return <VersionDetailView data={data} locale={locale} freshness={freshness} />;
}
