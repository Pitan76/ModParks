"use client";

import type { ComponentProps } from "react";
import IdeaLikeButton from "@/components/idea/IdeaLikeButton";
import TranslatedDescription from "@/components/project/TranslatedDescription";
import { useIdeaViewer } from "./IdeaViewer";

/** いいねのボタンは初期値だけを受け取るため、閲覧者の値が届いたら作り直す */
export function ViewerIdeaLikeButton(props: Omit<ComponentProps<typeof IdeaLikeButton>, "initialLiked" | "isLoggedIn">) {
  const v = useIdeaViewer();
  return <IdeaLikeButton key={`${v.userId}:${v.isLiked}`} {...props} initialLiked={v.isLiked} isLoggedIn={!!v.userId} />;
}

export function IdeaTranslatedDescription(props: Omit<ComponentProps<typeof TranslatedDescription>, "isLoggedIn">) {
  return <TranslatedDescription {...props} isLoggedIn={!!useIdeaViewer().userId} />;
}
