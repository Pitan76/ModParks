"use client";

import type { ComponentProps } from "react";
import ProjectDetailHeader from "@/components/project/ProjectDetailHeader";
import ProjectTabsManager from "@/components/project/ProjectTabsManager";
import ProjectComments from "@/components/project/ProjectComments";
import ProjectInfoBox from "@/components/project/ProjectInfoBox";
import TranslatedDescription from "@/components/project/TranslatedDescription";
import ScanStatusBanner from "@/components/project/ScanStatusBanner";
import { useProjectViewer } from "./ProjectViewer";

/**
 * 既存の部品へ、閲覧者によって変わる値を API から取った値で渡す。
 * ページ（サーバーで描く・ビルド時に生成する）からは閲覧者に依らない値だけを渡す。
 */

type HeaderProps = Omit<ComponentProps<typeof ProjectDetailHeader>, "canEdit" | "isLoggedIn" | "currentUserId" | "isFavorited" | "isSubscribed">;

/** お気に入り・購読のボタンは初期値だけを受け取るため、閲覧者の値が届いたら作り直す */
export function ViewerProjectHeader(props: HeaderProps) {
  const v = useProjectViewer();
  return (
    <ProjectDetailHeader key={`${v.userId}:${v.isFavorited}:${v.isSubscribed}`} {...props}
      canEdit={v.isOwner} isLoggedIn={!!v.userId} currentUserId={v.userId ?? undefined} isFavorited={v.isFavorited} isSubscribed={v.isSubscribed} />
  );
}

export function ViewerProjectTabs(props: Omit<ComponentProps<typeof ProjectTabsManager>, "canEdit">) {
  return <ProjectTabsManager {...props} canEdit={useProjectViewer().isOwner} />;
}

/** コメント欄の書式の既定値は閲覧者の設定なので、届いたら入力欄を作り直す */
export function ViewerProjectComments(props: Omit<ComponentProps<typeof ProjectComments>, "isLoggedIn" | "currentUserId" | "defaultCommentBodyFormat">) {
  const v = useProjectViewer();
  return (
    <ProjectComments key={`${v.userId}:${v.defaultCommentBodyFormat}`} {...props}
      isLoggedIn={!!v.userId} currentUserId={v.userId ?? undefined} defaultCommentBodyFormat={v.defaultCommentBodyFormat} />
  );
}

export function ViewerProjectInfoBox(props: Omit<ComponentProps<typeof ProjectInfoBox>, "isAuthenticated">) {
  return <ProjectInfoBox {...props} isAuthenticated={!!useProjectViewer().userId} />;
}

export function ViewerTranslatedDescription(props: Omit<ComponentProps<typeof TranslatedDescription>, "isLoggedIn">) {
  return <TranslatedDescription {...props} isLoggedIn={!!useProjectViewer().userId} />;
}

/** 検出内容と異議申請は編集できる閲覧者にだけ出す */
export function ViewerScanBanner(props: Omit<ComponentProps<typeof ScanStatusBanner>, "scanFindings" | "canAppeal">) {
  const v = useProjectViewer();
  return <ScanStatusBanner {...props} scanFindings={v.scanFindings} canAppeal={v.canEdit} />;
}
