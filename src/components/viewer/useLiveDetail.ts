"use client";

import { useState } from "react";
import { useAppData } from "@/lib/http/useAppData";
import type { ViewerFreshness } from "./useViewerValue";

type DetailResult<D> = { status: "ok"; data: D } | { status: "notFound" | "redirect" | "unavailable" };

/**
 * 書き出した HTML の詳細ページを、ビルド後の変化に追従させる。
 * 閲覧者の値の API が「HTML より新しい」と知らせたら本文の API から取り直し、「見られない」と知らせたら gone にする。
 * 取り直しの間は HTML の内容を出したままにする。
 * @param refreshPath 本文の API（/api/app/public/...）
 */
export function useLiveDetail<D>(initial: D, updatedAt: Date | string | number | null | undefined, refreshPath: string) {
  const [outdated, setOutdated] = useState(false);
  const [goneByViewer, setGone] = useState(false);
  const latest = useAppData<DetailResult<D>>(outdated ? refreshPath : null);

  const freshness: ViewerFreshness = {
    builtAt: updatedAt == null ? undefined : new Date(updatedAt).getTime(),
    onOutdated: () => setOutdated(true),
    onGone: () => setGone(true),
  };
  const ready = latest.status === "ready" ? latest.data : null;
  const data = ready && "data" in ready ? ready.data : initial;
  return { data, freshness, gone: goneByViewer || ready?.status === "notFound" };
}
