"use client";

import type { ReactNode } from "react";
import type { AdminPageData as Data, AdminPageName } from "@modparks/core/admin/pages";
import ApiPageData from "@/components/pages/ApiPageData";

/** 管理画面の 1 ページの表示データを /api/app/admin/pages/:page から取る */
export default function AdminPageData<P extends AdminPageName>({ page, params, children }: {
  page: P;
  params?: Record<string, string>;
  children: (data: Data<P>) => ReactNode;
}) {
  return <ApiPageData<Data<P>> path={`/api/app/admin/pages/${page}`} params={params}>{children}</ApiPageData>;
}
