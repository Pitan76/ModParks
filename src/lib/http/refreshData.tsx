"use client";

import { createContext, useContext } from "react";
import { useRouter } from "next/navigation";

/**
 * 操作のあとに表示データを読み直す手段。ページを静的に書き出すと router.refresh() では
 * API の値が読み直されないため、データを取った側（AdminPageData など）がここへ読み直しを渡す。
 */
const RefreshContext = createContext<(() => void) | null>(null);

export const RefreshDataProvider = RefreshContext.Provider;

/** 読み直しを渡す側の外（サーバーで描くページ）では従来どおり router.refresh() になる */
export function useRefreshData(): () => void {
  const router = useRouter();
  return useContext(RefreshContext) ?? (() => router.refresh());
}
