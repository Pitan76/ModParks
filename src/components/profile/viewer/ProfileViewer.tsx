"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ANONYMOUS_PROFILE_VIEWER, type ProfileViewer } from "@modparks/core/viewer/types";

/**
 * プロフィールのページのうち、閲覧者によって変わる値（本人か・フォロー中かなど）。
 * ページの HTML は誰が見ても同じにする（ビルド時に生成するため）ので、表示後に API から取って配る。
 */
const ViewerContext = createContext<ProfileViewer>(ANONYMOUS_PROFILE_VIEWER);

export function ProfileViewerProvider({ profileUserId, children }: { profileUserId: string; children: ReactNode }) {
  const [viewer, setViewer] = useState<ProfileViewer>(ANONYMOUS_PROFILE_VIEWER);
  useEffect(() => {
    let active = true;
    fetch(`/api/app/viewer/profiles/${encodeURIComponent(profileUserId)}`, { cache: "no-store" })
      .then(async (res) => (res.ok ? ((await res.json()) as ProfileViewer) : ANONYMOUS_PROFILE_VIEWER))
      .then((v) => { if (active) setViewer(v); })
      .catch(() => {});
    return () => { active = false; };
  }, [profileUserId]);
  return <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>;
}

export const useProfileViewer = () => useContext(ViewerContext);

/** 本人にだけ見せる部分（管理への入口など） */
export function ProfileOwnerOnly({ children }: { children: ReactNode }) {
  return useProfileViewer().isOwner ? <>{children}</> : null;
}
