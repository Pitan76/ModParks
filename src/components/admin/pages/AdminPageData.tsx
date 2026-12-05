"use client";

import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { AdminPageData as Data, AdminPageName } from "@modparks/core/admin/pages";
import { useAppData } from "@/lib/http/useAppData";
import PageLoading from "@/components/ui/PageLoading";

/**
 * 管理画面の 1 ページの表示データを API から取り、揃ってから中身を描く。
 * ページの URL のクエリ（ページ送りなど）はそのまま API へ渡す。
 */
export default function AdminPageData<P extends AdminPageName>({ page, children }: {
  page: P;
  children: (data: Data<P>) => ReactNode;
}) {
  const t = useTranslations("Common");
  const query = useSearchParams().toString();
  const state = useAppData<Data<P>>(`/api/app/admin/pages/${page}${query ? `?${query}` : ""}`);

  if (state.status === "loading") return <PageLoading />;
  if (state.status === "error") return <Alert severity="error">{t("errorOccurred")}</Alert>;
  return <>{children(state.data)}</>;
}
