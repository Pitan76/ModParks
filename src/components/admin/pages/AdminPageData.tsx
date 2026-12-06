"use client";

import { useState, type ReactNode } from "react";
import Alert from "@mui/material/Alert";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { AdminPageData as Data, AdminPageName } from "@modparks/core/admin/pages";
import { useAppData } from "@/lib/http/useAppData";
import { RefreshDataProvider } from "@/lib/http/refreshData";
import PageLoading from "@/components/ui/PageLoading";

/**
 * 管理画面の 1 ページの表示データを API から取り、揃ってから中身を描く。
 * ページの URL のクエリ（ページ送りなど）はそのまま API へ渡す。
 */
export default function AdminPageData<P extends AdminPageName>({ page, params, children }: {
  page: P;
  /** URL のパスに含まれる値（/admin/trust/[userId] の userId など）。クエリに足して渡す */
  params?: Record<string, string>;
  children: (data: Data<P>) => ReactNode;
}) {
  const t = useTranslations("Common");
  const search = new URLSearchParams(useSearchParams().toString());
  for (const [k, v] of Object.entries(params ?? {})) search.set(k, v);
  const query = search.toString();
  const [version, setVersion] = useState(0);
  const state = useAppData<Data<P>>(`/api/app/admin/pages/${page}${query ? `?${query}` : ""}`, version);

  if (state.status === "loading") return <PageLoading />;
  if (state.status === "error") return <Alert severity="error">{t("errorOccurred")}</Alert>;
  return <RefreshDataProvider value={() => setVersion((v) => v + 1)}>{children(state.data)}</RefreshDataProvider>;
}
