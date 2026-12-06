"use client";

import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import CardGrid from "@/components/ui/CardGrid";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import ProjectCardList from "@/components/project/ProjectCardList";
import ProfileSortSelect from "@/components/profile/ProfileSortSelect";
import CollectionCard from "@/components/list/CollectionCard";
import PaginationControls from "@/components/ui/PaginationControls";
import LinkButton from "@/components/ui/LinkButton";
import { Link as RoutingLink } from "@/lib/i18n/routing";
import IdeaCardList from "@/components/idea/IdeaCardList";
import { ProfileViewerProvider, ProfileOwnerOnly, useProfileViewer } from "@/components/profile/viewer/ProfileViewer";
import type { ViewerFreshness } from "@/components/viewer/useViewerValue";
import { ViewerProfileHeader } from "@/components/profile/viewer/ProfileViewerParts";
import ProfilePinnedSection from "./ProfilePinnedSection";
import { useTranslations } from "next-intl";
import type { ProfilePageData } from "@modparks/core/pages/public/profilePage";
import { PROFILE_IDEAS_PER_PAGE, toProfileQueryString, type ProfilePageQuery } from "@modparks/core/pages/public/profilePageQuery";
import type { ProfilePageResult } from "@modparks/core/pages/public/profilePage";
import { useAppData } from "@/lib/http/useAppData";
import { useLocale } from "next-intl";
import IdeasVisibilityToggle from "./IdeasVisibilityToggle";

/** 現在の表示条件を保ったまま、アイデア欄だけ次のページへ進めるクエリ */
const ideasMoreQuery = (q: ProfilePageQuery) => toProfileQueryString({ ...q, ideasPage: q.ideasPage + 1 });

/**
 * プロフィールの本文。本人と分かったら、下書き・非公開も混ぜた本人用の内容を取り直して差し替える
 * （以前の、サーバーが本人を見分けていた頃と同じ見た目にするため）。本人以外は通信を増やさない。
 */
/** @param freshness 書き出した HTML から描くときだけ渡す（退会したら隠す） */
export default function ProfileDetailView({ data, freshness }: { data: ProfilePageData; freshness?: ViewerFreshness }) {
  return (
    <ProfileViewerProvider profileUserId={data.user.id} freshness={freshness}>
      <OwnerAwareBody data={data} />
    </ProfileViewerProvider>
  );
}

function OwnerAwareBody({ data }: { data: ProfilePageData }) {
  const { isOwner } = useProfileViewer();
  const locale = useLocale();
  const query = toProfileQueryString(data.query);
  const path = isOwner && !data.isOwner
    ? `/api/app/public/profiles/${encodeURIComponent(data.user.username ?? "")}?locale=${locale}${query ? `&${query}` : ""}`
    : null;
  const state = useAppData<ProfilePageResult>(path);
  const owned = state.status === "ready" && state.data.status === "ok" ? state.data.data : null;
  return <ProfileBody data={owned ?? data} />;
}

/** ビルド時のデータでも、API から取ったデータ（条件付き・ビルド後の新規・本人用）でも同じ見た目で描く */
function ProfileBody({ data }: { data: ProfilePageData }) {
  const t = useTranslations("Profile");
  const { user, content, query } = data;
  const { page, limit } = query;
  const ideasOffset = (query.ideasPage - 1) * PROFILE_IDEAS_PER_PAGE;
  const { totalCount, visibleProjects, favoritedProjects, userCollections, stats, displayTotalProjects, pinnedItems, authorIdeas, totalIdeaCount, showIdeas } = content;
  const showIdeasSection = data.isOwner || (showIdeas && totalIdeaCount > 0);

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 6 }, px: { xs: 2, sm: 3 } }}>
      <ViewerProfileHeader user={user} followersCount={content.followersCount} followingCount={content.followingCount} stats={stats} />

      <ProfilePinnedSection items={pinnedItems} />

      {visibleProjects.length > 0 && (
        <PaginationControls totalCount={totalCount} currentPage={page} currentLimit={limit} sx={{ mt: 2, mb: 1 }} />
      )}

      <ProjectCardList
        projects={visibleProjects}
        storageKey="profileProjectsLayout"
        defaultLayout="grid"
        headerLeft={
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 0, fontSize: { xs: "1.3rem", sm: "1.5rem" } }}>
            {t("projects")}{" "}
            <Box component="span" sx={{ color: "text.secondary", fontSize: "1.1rem", fontWeight: "normal", ml: 0.5 }}>
              ({displayTotalProjects})
            </Box>
          </Typography>
        }
        headerRight={
          <>
            <ProfileSortSelect />
            <ProfileOwnerOnly>
              <RoutingLink href="/projects?author=me" prefetch={false} style={{ textDecoration: "none" }}>
                <Button variant="outlined" size="small" sx={{ height: "100%" }}>
                  {t("manage")}
                </Button>
              </RoutingLink>
            </ProfileOwnerOnly>
          </>
        }
        emptyContent={<Alert severity="info" sx={{ mt: 2 }}>{t("noProjects")}</Alert>}
        footer={visibleProjects.length > 0 && <PaginationControls totalCount={totalCount} currentPage={page} currentLimit={limit} />}
      />

      <Typography variant="h5" sx={{ fontWeight: 700, mt: 6, mb: 3 }}>
        {t("lists")}
      </Typography>

      {userCollections.length > 0 ? (
        <CardGrid gap={2}>
          {userCollections.map((c) => (
            <CollectionCard key={c.id} collection={c} />
          ))}
        </CardGrid>
      ) : (
        <Alert severity="info" sx={{ mt: 2 }}>{t("noLists")}</Alert>
      )}

      <ProjectCardList
        projects={favoritedProjects}
        storageKey="profileFavoritesLayout"
        defaultLayout="grid"
        headerLeft={
          <Typography variant="h5" sx={{ fontWeight: 700, mt: 6, mb: 0 }}>
            {t("favorites")}
          </Typography>
        }
        emptyContent={<Alert severity="info" sx={{ mt: 2 }}>{t("noFavorites")}</Alert>}
      />

      {showIdeasSection && (
        <Box sx={{ mt: 6 }}>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, flexWrap: "wrap", mb: 3 }}>
            <Typography variant="h5" sx={{ fontWeight: 700 }}>
              {t("ideas")}
            </Typography>
            {data.isOwner && <IdeasVisibilityToggle initial={showIdeas} />}
          </Box>
          {authorIdeas.length > 0 ? (
            <>
              <IdeaCardList ideas={authorIdeas} />
              {ideasOffset + authorIdeas.length < totalIdeaCount && (
                <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
                  <LinkButton href={`?${ideasMoreQuery(query)}`} variant="outlined">
                    {t("loadMoreIdeas")}
                  </LinkButton>
                </Box>
              )}
            </>
          ) : (
            <Alert severity="info">{t("noIdeasPosted")}</Alert>
          )}
        </Box>
      )}
    </Container>
  );
}
