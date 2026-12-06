"use client";

import { useMemo, useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
};

/**
 * 現在の URL クエリを読む。
 * useSearchParams は静的書き出しで最寄りの Suspense までクライアント描画に倒れ、本文が HTML から消えるため代わりに使う。
 * HTML 生成時と hydration 時は空として扱い、マウント後に実際の値へ切り替わる。
 * router.push による変更は再描画時の getSnapshot で拾う。
 */
export function useLocationSearch(): URLSearchParams {
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => "");
  // 文字列が同じ間は同じオブジェクトを返す（依存配列に入れても再実行が続かないように）
  return useMemo(() => new URLSearchParams(search), [search]);
}
