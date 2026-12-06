"use client";

import type { ReactNode } from "react";
import type { UserPageData as Data, UserPageName } from "@modparks/core/pages/user";
import RequireLogin from "@/components/auth/RequireLogin";
import ApiPageData from "./ApiPageData";

/** ログインが必要な画面の表示データを /api/app/pages/:page から取る。未ログインならログイン画面へ戻す */
export default function UserPageData<P extends UserPageName>({ page, params, children }: {
  page: P;
  params?: Record<string, string>;
  children: (data: Data<P>) => ReactNode;
}) {
  return (
    <RequireLogin>
      <ApiPageData<Data<P>> path={`/api/app/pages/${page}`} params={params}>{children}</ApiPageData>
    </RequireLogin>
  );
}
