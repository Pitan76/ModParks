"use client";

import { useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
};

/**
 * 実際の URL のパスから、指定した区切りの直後の値（/projects/:slug の slug など）を読む。
 * 未生成ページは Worker が共通の空の画面を返すため、params ではなくブラウザの URL を正とする。
 * HTML 生成時と hydration 時は null。
 */
export function useLocationSegment(after: string): string | null {
  const pathname = useSyncExternalStore(subscribe, () => window.location.pathname, () => null);
  if (!pathname) return null;
  const parts = pathname.split("/").filter(Boolean);
  const index = parts.indexOf(after);
  if (index < 0 || index + 1 >= parts.length) return null;
  return decodeURIComponent(parts[index + 1]);
}
