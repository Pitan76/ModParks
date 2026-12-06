"use client";

import { useEffect } from "react";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";
import type { ProfilePageResult } from "@modparks/core/pages/public/profilePage";
import { isDefaultProfileQuery, parseProfilePageQuery } from "@modparks/core/pages/public/profilePageQuery";
import { useAppData } from "@/lib/http/useAppData";
import { useLocationSearch } from "@/lib/hooks/useLocationSearch";
import { useLocationSegment } from "@/lib/hooks/useLocationSegment";
import { useRouter } from "@/lib/i18n/routing";
import PageLoading from "@/components/ui/PageLoading";
import ProfileDetailView from "./ProfileDetailView";

/**
 * プロフィールを出す。条件なしならビルド時の結果（initial）をそのまま出し、
 * 条件付き（ページ送り・並び替え）とビルド後の新規ユーザー（initial なし）は API から取る。
 */
export default function ProfileDetailClient({ initial }: { initial: ProfilePageResult | null }) {
  const locale = useLocale();
  const username = useLocationSegment("profile");
  const search = useLocationSearch();
  const needFetch = !initial || !isDefaultProfileQuery(parseProfilePageQuery(search));
  search.set("locale", locale);
  const path = needFetch && username ? `/api/app/public/profiles/${encodeURIComponent(username)}?${search.toString()}` : null;
  const state = useAppData<ProfilePageResult>(path);

  if (!needFetch && initial) return <ProfileResult result={initial} />;
  if (state.status === "ready") return <ProfileResult result={state.data} />;
  if (state.status === "error") return <ProfileResult result={{ status: "notFound" }} />;
  // 条件付きの読み込み中は、ビルド時の内容を出したままにして画面が空になるのを避ける
  return initial ? <ProfileResult result={initial} /> : <PageLoading />;
}

function ProfileResult({ result }: { result: ProfilePageResult }) {
  const t = useTranslations("Profile");
  const router = useRouter();
  const redirectTo = result.status === "redirect" ? result.username : null;

  useEffect(() => {
    if (redirectTo) router.replace(`/profile/${redirectTo}`);
  }, [redirectTo, router]);

  if (result.status === "ok") return <ProfileDetailView data={result.data} />;
  if (result.status === "redirect") return <PageLoading />;
  return (
    <Container maxWidth="md" sx={{ py: 10, textAlign: "center" }}>
      <Typography variant="h5" color="text.secondary">
        {t(result.status === "unavailable" ? result.reason : "notFound")}
      </Typography>
    </Container>
  );
}
