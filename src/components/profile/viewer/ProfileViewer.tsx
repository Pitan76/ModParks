"use client";

import { createContext, useContext, type ReactNode } from "react";
import { ANONYMOUS_PROFILE_VIEWER, type ProfileViewer } from "@modparks/core/viewer/types";
import { useViewerValue, type ViewerFreshness } from "@/components/viewer/useViewerValue";

/**
 * プロフィールのページのうち、閲覧者によって変わる値（本人か・フォロー中かなど）。
 * ページの HTML は誰が見ても同じにする（ビルド時に生成するため）ので、表示後に API から取って配る。
 */
const ViewerContext = createContext<ProfileViewer>(ANONYMOUS_PROFILE_VIEWER);

export function ProfileViewerProvider({ profileUserId, freshness, children }: {
  profileUserId: string;
  freshness?: ViewerFreshness;
  children: ReactNode;
}) {
  const viewer = useViewerValue(`/api/app/viewer/profiles/${encodeURIComponent(profileUserId)}`, ANONYMOUS_PROFILE_VIEWER, freshness);
  return <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>;
}

export const useProfileViewer = () => useContext(ViewerContext);

/** 本人にだけ見せる部分（管理への入口など） */
export function ProfileOwnerOnly({ children }: { children: ReactNode }) {
  return useProfileViewer().isOwner ? <>{children}</> : null;
}
