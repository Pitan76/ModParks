"use client";

import { createContext, useContext, type ReactNode } from "react";
import { ANONYMOUS_IDEA_VIEWER, type IdeaViewer } from "@modparks/core/viewer/types";
import { useViewerValue, type ViewerFreshness } from "@/components/viewer/useViewerValue";

/**
 * アイデアのページのうち、閲覧者によって変わる値（管理できるか・いいね済みかなど）。
 * ページの HTML は誰が見ても同じにする（ビルド時に生成するため）ので、表示後に API から取って配る。
 * 取れるまでは未ログインの値を使う。
 */
const ViewerContext = createContext<IdeaViewer>(ANONYMOUS_IDEA_VIEWER);

export function IdeaViewerProvider({ ideaId, freshness, children }: { ideaId: string; freshness?: ViewerFreshness; children: ReactNode }) {
  const viewer = useViewerValue(`/api/app/viewer/ideas/${encodeURIComponent(ideaId)}`, ANONYMOUS_IDEA_VIEWER, freshness);

  return <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>;
}

export const useIdeaViewer = () => useContext(ViewerContext);

/** 作者・管理者には manager を、それ以外には others を出す */
export function ManagerSwitch({ manager, others = null }: { manager: ReactNode; others?: ReactNode }) {
  return <>{useIdeaViewer().canManage ? manager : others}</>;
}

/** ログイン中の閲覧者にだけ出す。authorId を渡すと作者本人には出さない（自分への通報など） */
export function SignedInOnly({ exceptAuthorId, children }: { exceptAuthorId?: string; children: ReactNode }) {
  const { userId } = useIdeaViewer();
  if (!userId || userId === exceptAuthorId) return null;
  return <>{children}</>;
}
