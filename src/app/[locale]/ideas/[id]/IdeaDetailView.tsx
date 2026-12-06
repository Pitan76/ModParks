"use client";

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
import type { ViewerFreshness } from "@/components/viewer/useViewerValue";
import { ViewerIdeaLikeButton, IdeaTranslatedDescription } from "@/components/idea/viewer/IdeaViewerParts";
import { formatDate } from "@modparks/core/utils/format";
import DateTimeTooltip from "@/components/ui/DateTimeTooltip";
import { Link } from "@/lib/i18n/routing";
import { SITE_URL } from "@modparks/core/config";
import ResolvedProjects from "./ResolvedProjects";
import IdeaComments from "./IdeaComments";
import ReportDialog from "@/components/project/ReportDialog";
import ProjectTagBadge from "@/components/project/ProjectTagBadge";
import LoaderBadgeList from "@/components/project/LoaderBadgeList";
import McVersionBadgeList from "@/components/project/McVersionBadgeList";
import { useTranslations } from "next-intl";
import type { IdeaDetailData } from "@modparks/core/pages/public/ideaDetail";

/** 見出し下のバッジ列で展開するMCバージョン数。超過分は「+N」に畳む */
const MC_VERSION_VISIBLE_COUNT = 5;

/** 保存値は JSON 文字列。壊れた値でも本文は出したいので空として扱う */
function readStringArray(value: string | null): string[] {
  if (!value) return [];
  try {
    return JSON.parse(value);
  } catch {
    return [];
  }
}

/**
 * アイデア詳細ページの本文。ビルド時のデータでも、HTML の無いページで API から取ったデータでも同じ見た目で描く。
 * @param id URL のアイデア ID（slug）。共有・通報・コメントの宛先に使う
 */
export default function IdeaDetailView({ data, id, locale, commentsLimit, freshness }: {
  data: IdeaDetailData;
  id: string;
  locale: string;
  commentsLimit: number;
  /** 書き出した HTML から描くときだけ渡す（IdeaDetailClient） */
  freshness?: ViewerFreshness;
}) {
  const tIdea = useTranslations("Idea");
  const tNav = useTranslations("Nav");
  const { ideaData, display, initialCount, comments, totalCommentThreads, resolvedProjects, availableTags, availablePlatforms } = data;
  const parsedMcVersions = readStringArray(ideaData.mcVersions);
  const parsedLoaders = readStringArray(ideaData.loaders);

  return (
    <IdeaViewerProvider ideaId={ideaData.id} freshness={freshness}>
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
