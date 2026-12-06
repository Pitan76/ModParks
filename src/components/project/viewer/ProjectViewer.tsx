"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ANONYMOUS_PROJECT_VIEWER, type ProjectViewer } from "@modparks/core/viewer/types";
import { readCookieFavorites } from "@/lib/http/favoriteApi";

/**
 * プロジェクトのページのうち、閲覧者によって変わる値（編集できるか・お気に入り・購読など）。
 * ページの HTML は誰が見ても同じにする（ビルド時に生成するため）ので、表示後に API から取って配る。
 * 取れるまでは未ログインの値を使う（未ログインの閲覧者には最初から正しい表示になる）。
 */
const ViewerContext = createContext<ProjectViewer>(ANONYMOUS_PROJECT_VIEWER);

async function loadViewer(projectId: string): Promise<ProjectViewer> {
  const res = await fetch(`/api/app/viewer/projects/${encodeURIComponent(projectId)}`, { cache: "no-store" });
  const viewer: ProjectViewer = res.ok ? await res.json() : ANONYMOUS_PROJECT_VIEWER;
  // 未ログインのお気に入りはブラウザの Cookie にしかない
  return viewer.userId ? viewer : { ...viewer, isFavorited: readCookieFavorites().includes(projectId) };
}

export function ProjectViewerProvider({ projectId, recordView, children }: {
  projectId: string;
  /** 閲覧数を記録するか（公開プロジェクトのページだけ） */
  recordView: boolean;
  children: ReactNode;
}) {
  const [viewer, setViewer] = useState<ProjectViewer>(ANONYMOUS_PROJECT_VIEWER);

  useEffect(() => {
    let active = true;
    loadViewer(projectId).then((v) => { if (active) setViewer(v); }).catch(() => {});
    if (recordView) fetch(`/api/app/projects/${encodeURIComponent(projectId)}/view`, { method: "POST" }).catch(() => {});
    return () => { active = false; };
  }, [projectId, recordView]);

  return <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>;
}

export const useProjectViewer = () => useContext(ViewerContext);

/** 編集できる閲覧者にだけ見せる部分 */
export function EditorOnly({ children }: { children: ReactNode }) {
  return useProjectViewer().canEdit ? <>{children}</> : null;
}

/** 作者本人には見せない部分（自分のページの広告など） */
export function HiddenFromOwner({ children }: { children: ReactNode }) {
  return useProjectViewer().isOwner ? null : <>{children}</>;
}
