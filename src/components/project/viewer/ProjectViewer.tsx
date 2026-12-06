"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { ANONYMOUS_PROJECT_VIEWER, type ProjectViewer } from "@modparks/core/viewer/types";
import { readCookieFavorites } from "@/lib/http/favoriteApi";
import { useViewerValue, type ViewerFreshness } from "@/components/viewer/useViewerValue";

export type { ViewerFreshness };

/**
 * プロジェクトのページのうち、閲覧者によって変わる値（編集できるか・お気に入り・購読など）。
 * ページの HTML は誰が見ても同じにする（ビルド時に生成するため）ので、表示後に API から取って配る。
 * 取れるまでは未ログインの値を使う（未ログインの閲覧者には最初から正しい表示になる）。
 */
const ViewerContext = createContext<ProjectViewer>(ANONYMOUS_PROJECT_VIEWER);

/** 未ログインのお気に入りはブラウザの Cookie にしかない */
const withCookieFavorite = (projectId: string) => (viewer: ProjectViewer): ProjectViewer =>
  viewer.userId ? viewer : { ...viewer, isFavorited: readCookieFavorites().includes(projectId) };

export function ProjectViewerProvider({ projectId, versionId, recordView, freshness, children }: {
  projectId: string;
  /** バージョンのページなら、その ID（スキャンの検出内容を取るため） */
  versionId?: string;
  /** 閲覧数を記録するか（公開プロジェクトのページだけ） */
  recordView: boolean;
  freshness?: ViewerFreshness;
  children: ReactNode;
}) {
  const query = versionId ? `?versionId=${encodeURIComponent(versionId)}` : "";
  const url = `/api/app/viewer/projects/${encodeURIComponent(projectId)}${query}`;
  const viewer = useViewerValue(url, ANONYMOUS_PROJECT_VIEWER, freshness, withCookieFavorite(projectId));

  useEffect(() => {
    if (recordView) fetch(`/api/app/projects/${encodeURIComponent(projectId)}/view`, { method: "POST" }).catch(() => {});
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

/** 危険と判定されたファイルのダウンロードは、編集できる閲覧者（確認のため）にだけ出す */
export function DownloadableFor({ malicious, children }: { malicious: boolean; children: ReactNode }) {
  const { canEdit } = useProjectViewer();
  return !malicious || canEdit ? <>{children}</> : null;
}
