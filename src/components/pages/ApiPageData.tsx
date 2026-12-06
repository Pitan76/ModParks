"use client";

import { useState, type ReactNode } from "react";
import Alert from "@mui/material/Alert";
import { useLocationSearch } from "@/lib/hooks/useLocationSearch";
import { useTranslations } from "next-intl";
import { useAppData } from "@/lib/http/useAppData";
import { RefreshDataProvider } from "@/lib/http/refreshData";
import PageLoading from "@/components/ui/PageLoading";

/**
 * ページの表示データを API から取り、揃ってから中身を描く。操作のあとは配下から読み直せる。
 * ページの URL のクエリ（ページ送りなど）はそのまま API へ渡す。
 */
export default function ApiPageData<T>({ path, params, children }: {
  /** クエリを除いた API のパス */
  path: string;
  /** URL のパスに含まれる値（slug など）。クエリに足して渡す */
  params?: Record<string, string>;
  children: (data: T) => ReactNode;
}) {
  const t = useTranslations("Common");
  const search = new URLSearchParams(useLocationSearch().toString());
  for (const [k, v] of Object.entries(params ?? {})) search.set(k, v);
  const query = search.toString();
  const [version, setVersion] = useState(0);
  const state = useAppData<T>(`${path}${query ? `?${query}` : ""}`, version);

  if (state.status === "loading") return <PageLoading />;
  if (state.status === "error") return <Alert severity="error">{t("errorOccurred")}</Alert>;
  return <RefreshDataProvider value={() => setVersion((v) => v + 1)}>{children(state.data)}</RefreshDataProvider>;
}
