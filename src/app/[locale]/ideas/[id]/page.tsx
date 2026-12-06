import { notFound } from "next/navigation";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Avatar from "@mui/material/Avatar";
import Breadcrumb from "@/components/ui/Breadcrumb";
import LinkButton from "@/components/ui/LinkButton";
import IdeaDetailCard from "@/components/idea/IdeaDetailCard";
import IdeaOwnerActions from "@/components/idea/IdeaOwnerActions";
import IdeaStatusControl from "@/components/idea/IdeaStatusControl";
import ShareMenuButton from "@/components/ui/ShareMenuButton";
import DescriptionRenderer from "@/components/ui/DescriptionRenderer";
import { IdeaViewerProvider, ManagerSwitch, SignedInOnly } from "@/components/idea/viewer/IdeaViewer";
import { ViewerIdeaLikeButton, IdeaTranslatedDescription } from "@/components/idea/viewer/IdeaViewerParts";
import { formatDate } from "@modparks/core/utils/format";
import DateTimeTooltip from "@/components/ui/DateTimeTooltip";
import { Link } from "@/lib/i18n/routing";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SITE_URL } from "@modparks/core/config";
import { canonicalUrl, seoAlternates } from "@/lib/seo/canonical";
import { getIdeaMeta, getIdeaDetail } from "./ideaDetailData";
import ResolvedProjects from "./ResolvedProjects";
import IdeaComments from "./IdeaComments";
import ReportDialog from "@/components/project/ReportDialog";
import ProjectTagBadge from "@/components/project/ProjectTagBadge";
import LoaderBadgeList from "@/components/project/LoaderBadgeList";
import McVersionBadgeList from "@/components/project/McVersionBadgeList";

/** 見出し下のバッジ列で展開するMCバージョン数。超過分は「+N」に畳む */
const MC_VERSION_VISIBLE_COUNT = 5;

export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { id, locale } = await params;
  const idea = await getIdeaMeta(id);
  if (!idea) return { title: "Not Found", robots: { index: false, follow: false } };

  // 下書き・非公開は誰が見てもメタ情報を出さない（ページの HTML を閲覧者で変えないため）
  if (idea.visibility !== "public" && idea.visibility !== "unlisted") return { title: "Not Found", robots: { index: false, follow: false } };

  const title = idea.title;
  const description = idea.content.length > 150 ? idea.content.substring(0, 150) + "..." : idea.content;
  const path = `/ideas/${id}`;
  const url = canonicalUrl(path, locale);

  return {
    title,
    description,
    robots: idea.visibility === "public" ? undefined : { index: false, follow: true },
    openGraph: { title, description, type: "article", url },
    twitter: { card: "summary", title, description },
    alternates: seoAlternates(path, locale),
  };
}

const COMMENTS_PAGE_SIZE = 20;

interface IdeaDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ commentsLimit?: string }>;
}

export default async function IdeaDetailPage({ params, searchParams }: IdeaDetailPageProps) {
  const { id, locale } = await params;
  const { commentsLimit: commentsLimitStr } = await searchParams;
  setRequestLocale(locale);
  const tIdea = await getTranslations("Idea");
  const tNav = await getTranslations("Nav");

  const commentsLimit = Math.max(parseInt(commentsLimitStr as string) || COMMENTS_PAGE_SIZE, COMMENTS_PAGE_SIZE);

  const { getAvailableTags, getAvailablePlatforms } = await import("@/lib/queries/masterData");
  const [detail, availableTags, availablePlatforms] = await Promise.all([
    getIdeaDetail(id, { commentsLimit, locale }),
    getAvailableTags(),
    getAvailablePlatforms(),
  ]);
  if (!detail) return notFound();

  const { ideaData, display, initialCount, comments, totalCommentThreads, resolvedProjects } = detail;

  let parsedMcVersions: string[] = [];
  try {
    if (ideaData.mcVersions) parsedMcVersions = JSON.parse(ideaData.mcVersions);
  } catch {}

  let parsedLoaders: string[] = [];
  try {
    if (ideaData.loaders) parsedLoaders = JSON.parse(ideaData.loaders);
  } catch {}

  return (
    <IdeaViewerProvider ideaId={ideaData.id}>
    <Container maxWidth="md" sx={{ pt: 1, pb: 3, px: { xs: 2, sm: 3 } }}>
      <Breadcrumb items={[{ label: tNav("ideas"), href: "/ideas" }, { label: ideaData.title }]} />

      <IdeaDetailCard>
        <Box sx={{ display: "flex", gap: 2, alignItems: "center", mb: 3 }}>
          <Link
            href={`/profile/${ideaData.authorUsername}`}
            style={{ textDecoration: "none", color: "inherit", display: "flex", alignItems: "center", gap: 16 }}
          >
            <Avatar src={ideaData.authorAvatar || undefined} sx={{ width: 48, height: 48 }}>
              {ideaData.authorName?.[0] || "U"}
            </Avatar>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2, "&:hover": { textDecoration: "underline" } }}>
                {ideaData.authorName}
              </Typography>
              <DateTimeTooltip date={ideaData.createdAt!} placement="bottom">
                <Typography variant="caption" color="text.secondary" sx={{ cursor: "help" }}>
                  {formatDate(ideaData.createdAt!)}
                </Typography>
              </DateTimeTooltip>
            </Box>
          </Link>
          <Box sx={{ flexGrow: 1 }} />
          <ManagerSwitch manager={
            <IdeaOwnerActions
              ideaId={id}
              initialTitle={ideaData.title}
              initialContent={ideaData.content}
              initialContentFormat={ideaData.contentFormat}
              initialVisibility={ideaData.visibility ?? "public"}
              initialTags={ideaData.tags}
              initialMcVersions={parsedMcVersions}
              initialLoaders={parsedLoaders}
              availableTags={availableTags}
              availablePlatforms={availablePlatforms}
            />
          } />
        </Box>

        <Typography
          variant="h4"
          component="h1"
          sx={{ fontWeight: 800, mb: 2, fontSize: { xs: "1.6rem", sm: "2.125rem" }, wordBreak: "break-word", overflowWrap: "anywhere" }}
        >
          {ideaData.title}
        </Typography>

        {(ideaData.tags.length > 0 || parsedMcVersions.length > 0 || parsedLoaders.length > 0) && (
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center", mb: 3 }}>
            <LoaderBadgeList loaders={parsedLoaders} />
            <McVersionBadgeList mcVersions={parsedMcVersions} visibleCount={MC_VERSION_VISIBLE_COUNT} />
            {ideaData.tags.map((tag) => (
              <ProjectTagBadge key={tag} tag={tag} />
            ))}
          </Box>
        )}

        <Box sx={{ mb: 4 }}>
          {display ? (
            <IdeaTranslatedDescription
              postId={ideaData.id}
              locale={locale}
              original={{ body: ideaData.content, format: ideaData.contentFormat }}
              translation={display.translated ? { body: display.body, format: display.bodyFormat } : null}
              state={display.state}
              stale={display.stale}
              canTranslate={display.canTranslate}
            />
          ) : (
            <DescriptionRenderer content={ideaData.content} format={ideaData.contentFormat} />
          )}
        </Box>

        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: { xs: "stretch", sm: "center" },
            flexDirection: { xs: "column", sm: "row" },
            gap: 2,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <ViewerIdeaLikeButton ideaId={id} initialCount={initialCount} variant="icon" />
            <ShareMenuButton url={`${SITE_URL}/ideas/${id}`} title={ideaData.title} />
            <SignedInOnly exceptAuthorId={ideaData.authorId}>
              <ReportDialog targetType="idea" targetId={id} />
            </SignedInOnly>
          </Box>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              flexWrap: "wrap",
              justifyContent: { xs: "flex-start", sm: "flex-end" },
            }}
          >
            {ideaData.status !== "fulfilled" && (
              <SignedInOnly><LinkButton variant="contained" size="small" href={`/projects/new?ideaId=${id}`} sx={{ whiteSpace: "nowrap" }}>
                {tIdea("createProject")}
              </LinkButton></SignedInOnly>
            )}
            <ManagerSwitch manager={<IdeaStatusControl ideaId={id} initialStatus={ideaData.status} />} others={
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>
                {tIdea("statusLabel", {
                  status:
                    ideaData.status === "open"
                      ? tIdea("status.open")
                      : ideaData.status === "in_progress"
                      ? tIdea("status.in_progress")
                      : tIdea("status.resolved"),
                })}
              </Typography>
            } />
          </Box>
        </Box>
      </IdeaDetailCard>

      <ResolvedProjects projects={resolvedProjects} />

      <IdeaComments
        ideaId={id}
        comments={comments}
        totalCommentThreads={totalCommentThreads}
        commentsLimit={commentsLimit}
      />
    </Container>
    </IdeaViewerProvider>
  );
}
