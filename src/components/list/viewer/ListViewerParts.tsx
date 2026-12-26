"use client";

import Box from "@mui/material/Box";
import { useTranslations } from "next-intl";
import Typography from "@mui/material/Typography";
import { ANONYMOUS_LIST_VIEWER, type ListViewer } from "@modparks/core/viewer/types";
import ListActions from "@/components/list/ListActions";
import FollowListButton from "@/components/list/FollowListButton";
import { useViewerValue, type ViewerFreshness } from "@/components/viewer/useViewerValue";

/**
 * リストのページのうち、閲覧者によって変わる部分（編集の操作・フォロー）。
 * ページの HTML は誰が見ても同じにする（ビルド時に生成するため）ので、表示後に API から取って出し分ける。
 */
const useListViewer = (listId: string, freshness?: ViewerFreshness): ListViewer =>
  useViewerValue(`/api/app/viewer/lists/${encodeURIComponent(listId)}`, ANONYMOUS_LIST_VIEWER, freshness);

export function ListViewerControls({ collection, ownerUsername, followersCount, freshness }: {
  collection: Parameters<typeof ListActions>[0]["collection"];
  ownerUsername?: string;
  followersCount: number;
  freshness?: ViewerFreshness;
}) {
  const t = useTranslations("Common");
  const v = useListViewer(collection.id, freshness);
  return (
    <>
      <Box sx={{ mt: 1 }}>
        <ListActions isOwner={v.isOwner} collection={collection} ownerUsername={ownerUsername} />
      </Box>
      <Box sx={{ mt: 2 }}>
        {v.isOwner ? (
          <Typography variant="body2" color="text.secondary">
            <Box component="span" sx={{ fontWeight: 800, color: "text.primary" }}>{followersCount}</Box> {t("followers")}
          </Typography>
        ) : (
          // フォロー状態は初期値だけを受け取るため、閲覧者の値が届いたら作り直す
          <FollowListButton key={`${v.userId}:${v.isFollowing}`} collectionId={collection.id}
            initialIsFollowing={v.isFollowing} initialFollowersCount={followersCount} isLoggedIn={!!v.userId} />
        )}
      </Box>
    </>
  );
}
