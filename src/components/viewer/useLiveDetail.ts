"use client";

import { useState } from "react";
import { useAppData } from "@/lib/http/useAppData";
import type { ViewerFreshness } from "./useViewerValue";

type DetailResult<D> = { status: "ok"; data: D } | { status: "notFound" | "redirect" | "unavailable" };

/**
 * 書き出した HTML の詳細ページを、ビルド後の変化に追従させる。
 * 閲覧者の値の API が「HTML より新しい」と知らせたら本文の API から取り直し、「見られない」と知らせたら gone にする。
 * 取り直しの間は HTML の内容を出したままにする。
 * 閲覧者自身の操作（編集・コメントなど）のあとは refresh で取り直す。
 * @param refreshPath 本文の API（/api/app/public/...）
 */
export function useLiveDetail<D>(initial: D, updatedAt: Date | string | number | null | undefined, refreshPath: string) {
  // 0 は HTML のまま。1 以上なら API から取り、増えるたびに取り直す
  const [version, setVersion] = useState(0);
  const [goneByViewer, setGone] = useState(false);
  const latest = useAppData<DetailResult<D>>(version > 0 ? refreshPath : null, version);

  const freshness: ViewerFreshness = {
    builtAt: updatedAt == null ? undefined : new Date(updatedAt).getTime(),
    onOutdated: () => setVersion((v) => v || 1),
    onGone: () => setGone(true),
  };
  const ready = latest.status === "ready" ? latest.data : null;
  const data = ready && "data" in ready ? ready.data : initial;
  const refresh = () => setVersion((v) => v + 1);
  return { data, freshness, refresh, gone: goneByViewer || ready?.status === "notFound" };
}
