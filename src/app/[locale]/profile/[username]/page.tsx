import { notFound } from "next/navigation";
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
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link as RoutingLink } from "@/lib/i18n/routing";
import { SITE_URL } from "@modparks/core/config";
import { canonicalUrl, seoAlternates } from "@/lib/seo/canonical";
import IdeaCardList from "@/components/idea/IdeaCardList";
import { getProfileMeta, resolveProfileUser, getProfileContent } from "./profileData";
import { ProfileViewerProvider, ProfileOwnerOnly } from "@/components/profile/viewer/ProfileViewer";
import { ViewerProfileHeader } from "@/components/profile/viewer/ProfileViewerParts";
import ProfileOwnerExtras from "@/components/profile/viewer/ProfileOwnerExtras";
import ProfilePinnedSection from "./ProfilePinnedSection";
import { redirect } from "@/lib/i18n/routing";

interface PublicProfileProps {
  params: Promise<{ locale: string; username: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

/** 現在のクエリを保ったまま ideasPage だけ差し替える */
function buildIdeasMoreQuery(sp: { [key: string]: string | string[] | undefined }, nextIdeasPage: number): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    if (typeof value === "string" && key !== "ideasPage") params.set(key, value);
  }
  params.set("ideasPage", String(nextIdeasPage));
  return params.toString();
}

export async function generateMetadata({ params }: PublicProfileProps) {
  const { locale, username } = await params;
  const user = await getProfileMeta(username);
  if (!user || user.deletedAt || user.suspendedAt || user.deactivatedAt) {
    return { title: "Not Found", robots: { index: false, follow: false } };
  }

  const title = `${user.displayName || user.username} (@${user.username})`;
  const tMeta = await getTranslations({ locale, namespace: "Metadata" });
  const description = user.bio || tMeta("profileDescription", { name: user.displayName || user.username });
  const imageUrl = user.avatarUrl || SITE_URL + "/icon.png";
  const image = { url: imageUrl, width: 256, height: 256 };

  return {
    title,
    description,
    openGraph: { title, description, type: "profile", url: canonicalUrl(`/profile/${user.username}`, locale), images: [image] },
    twitter: { card: "summary", title, description, images: [image] },
    alternates: seoAlternates(`/profile/${user.username}`, locale),
  };
}

export default async function PublicProfilePage({ params, searchParams }: PublicProfileProps) {
  const { locale, username } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const page = parseInt(sp.page as string) || 1;
  const limit = Math.min(Math.max(parseInt(sp.limit as string) || 20, 10), 80);
  const offset = (page - 1) * limit;
  const sort = (sp.sort as string) || "updated";
  const ideasPage = parseInt(sp.ideasPage as string) || 1;
  const IDEAS_PER_PAGE = 20;
  const ideasOffset = (ideasPage - 1) * IDEAS_PER_PAGE;

  const t = await getTranslations("Profile");

  const resolved = await resolveProfileUser(username);
  if (!resolved) notFound();
  if ("redirectTo" in resolved) redirect({ href: `/profile/${resolved.redirectTo}`, locale: locale });

  const { user } = resolved;
  if (user.deletedAt) {
    return (
      <Container maxWidth="md" sx={{ py: 10, textAlign: "center" }}>
        <Typography variant="h5" color="text.secondary">
          {t("accountDeleted")}
        </Typography>
      </Container>
    );
  }

  if (user.suspendedAt) {
    return (
      <Container maxWidth="md" sx={{ py: 10, textAlign: "center" }}>
        <Typography variant="h5" color="text.secondary">
          {t("accountSuspended")}
        </Typography>
      </Container>
    );
  }

  if (user.deactivatedAt) {
    return (
      <Container maxWidth="md" sx={{ py: 10, textAlign: "center" }}>
        <Typography variant="h5" color="text.secondary">
          {t("accountDeactivated")}
        </Typography>
      </Container>
    );
  }

  // 公開ページはセッションを読まない（誰が見ても同じ HTML にするため）。本人用の未公開分はブラウザが API から足す
  const content = await getProfileContent(user, undefined, false, { limit, offset, sort, ideasLimit: IDEAS_PER_PAGE, ideasOffset, locale });
  const { totalCount, visibleProjects, favoritedProjects, userCollections, stats, displayTotalProjects, pinnedItems, authorIdeas, totalIdeaCount, showIdeas } = content;

  const showIdeasSection = showIdeas && totalIdeaCount > 0;

  return (
    <ProfileViewerProvider profileUserId={user.id}>
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 6 }, px: { xs: 2, sm: 3 } }}>
      <ViewerProfileHeader user={user} followersCount={content.followersCount} followingCount={content.followingCount} stats={stats} />

      <ProfileOwnerExtras showIdeas={showIdeas} />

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
            <CollectionCard key={c.id} collection={c as any} />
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
          </Box>
          {authorIdeas.length > 0 ? (
            <>
              <IdeaCardList ideas={authorIdeas} />
              {ideasOffset + authorIdeas.length < totalIdeaCount && (
                <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
                  <LinkButton href={`?${buildIdeasMoreQuery(sp, ideasPage + 1)}`} variant="outlined">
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
    </ProfileViewerProvider>
  );
}
