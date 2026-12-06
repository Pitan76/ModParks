"use client";

import type { ComponentProps } from "react";
import ProfileHeader from "@/app/[locale]/profile/[username]/ProfileHeader";
import { useProfileViewer } from "./ProfileViewer";

/** フォロー・購読のボタンは初期値だけを受け取るため、閲覧者の値が届いたら作り直す */
export function ViewerProfileHeader(props: Omit<ComponentProps<typeof ProfileHeader>, "isOwner" | "isLoggedIn" | "isFollowing" | "isSubscribed">) {
  const v = useProfileViewer();
  return (
    <ProfileHeader key={`${v.userId}:${v.isFollowing}:${v.isSubscribed}`} {...props}
      isOwner={v.isOwner} isLoggedIn={!!v.userId} isFollowing={v.isFollowing} isSubscribed={v.isSubscribed} />
  );
}
