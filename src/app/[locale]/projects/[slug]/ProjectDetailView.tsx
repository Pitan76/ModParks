"use client";

import type { ReactNode } from "react";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import { useTranslations } from "next-intl";
import type { ProjectDetailData } from "@modparks/core/pages/public/projectDetail";
import { ProjectViewerProvider, EditorOnly, HiddenFromOwner, type ViewerFreshness } from "@/components/project/viewer/ProjectViewer";
import { ViewerProjectHeader, ViewerProjectTabs, ViewerProjectComments, ViewerProjectInfoBox, ViewerTranslatedDescription } from "@/components/project/viewer/ProjectViewerParts";
import ProjectMediaCarousel from "@/components/project/ProjectMediaCarousel";
import ProjectVersionsTable from "@/components/project/ProjectVersionsTable";
import ProjectRecipes from "@/components/project/ProjectRecipes";
import ProjectMediaTab from "@/components/project/ProjectMediaTab";
import ProjectDependencies from "@/components/project/ProjectDependencies";
import LinkButton from "@/components/ui/LinkButton";

/** サイドバーを右カラムに回すのに必要なコンテンツ領域の幅(px) */
const TWO_COLUMN_MIN_WIDTH = 700;

/**
 * プロジェクト詳細ページの本文。ビルド時のデータでも、HTML の無いページで API から取ったデータでも同じ見た目で描く。
 * 広告はサーバーでしか組めないため、ビルド時のページだけが差し込む。
 */
export default function ProjectDetailView({ data, locale, sidebarAd, freshness }: {
  data: ProjectDetailData;
  locale: string;
  /** 書き出した HTML から描くときだけ渡す（ProjectDetailLive） */
  freshness?: ViewerFreshness;
  sidebarAd?: ReactNode;
}) {
  const t = useTranslations("Project");
  const { project: p, favoritesCount, dependencies, dependents, media, featuredMedia, display } = data;

  return (
  // 還元の配分スコアに使う閲覧数は、公開プロジェクトのみブラウザから記録する（関係者は API 側で除く）
  <ProjectViewerProvider projectId={p.id} recordView={p.visibility === "public"} freshness={freshness}>
  <Container maxWidth="lg" sx={{ pt: 1, pb: 3, px: { xs: 2, sm: 3 }, containerType: "inline-size" }}>
    {/* 左のナビゲーションサイドバーの開閉で使える幅が変わるため、
        ビューポート幅ではなくコンテナクエリで段組みを切り替える */}
    <Box
      sx={{
        display: "grid",
        gap: 3,
        gridTemplateColumns: "minmax(0, 1fr)",
        [`@container (min-width: ${TWO_COLUMN_MIN_WIDTH}px)`]: {
          gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)",
          alignItems:          "start",
        },
      }}
    >
      {/* ---- 左カラム: プロジェクト情報 ---- */}
      <Box sx={{ minWidth: 0, maxWidth: "100%" }}>
        
        <ViewerProjectHeader project={p} favoritesCount={favoritesCount} />

        <ProjectMediaCarousel items={featuredMedia.map((m) => ({ id: m.id, url: m.url, caption: m.caption }))} />

        <ViewerProjectTabs
          manageHref={`/projects/${p.slug}/edit`}
          issueTrackerUrl={p.issueTrackerUrl}
          recipesEnabled={p.recipesEnabled}
          mediaContent={
            media.length > 0 ? (
              <ProjectMediaTab media={media} />
            ) : undefined
          }
          recipesContent={
            <ProjectRecipes projectSlug={p.slug} locale={locale} />
          }
          descriptionContent={
            <Box>
              <ViewerTranslatedDescription
                postId={p.id}
                locale={locale}
                original={{ body: p.body, format: p.bodyFormat }}
                translation={display.translated
                  ? { body: display.body, format: display.bodyFormat }
                  : null}
                state={display.state}
                stale={display.stale}
                canTranslate={display.canTranslate}
              />
            </Box>
          }
          filesContent={
            <Box>
              <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, justifyContent: "space-between", alignItems: { xs: "stretch", sm: "center" }, gap: 2, mb: 2 }}>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {t("versions")}
                </Typography>
                <EditorOnly>
                  <LinkButton
                    variant="contained"
                    startIcon={<AddIcon />}
                    href={`/projects/${p.slug}/versions/new`}
                    sx={{ whiteSpace: "nowrap" }}
                  >
                    {t("header.addVersion")}
                  </LinkButton>
                </EditorOnly>
              </Box>

              {p.versions.length > 0 ? (
                <ProjectVersionsTable versions={p.versions} projectSlug={p.slug} />
              ) : (
                <Typography color="text.secondary">{t("noVersions")}</Typography>
              )}
            </Box>
          }
          dependenciesContent={
            <ProjectDependencies dependencies={dependencies} dependents={dependents} />
          }
        />

        {p.commentsEnabled && (
          <ViewerProjectComments projectSlug={p.slug} />
        )}
      </Box>

      {/* ---- 右カラム: サイドバー ---- */}
      <Box>
        {/* 情報カードと広告をまとめて追従させる。個別に sticky にすると
            固定されない側が上を通過して重なるため、必ずこのラッパーで行う */}
        <Box
          sx={{
            [`@container (min-width: ${TWO_COLUMN_MIN_WIDTH}px)`]: {
              position: "sticky",
              top:      80,
            },
          }}
        >
          <ViewerProjectInfoBox project={p} />
          {/* 作者本人には自分のページの広告を出さない（自己クリックによる
              無効トラフィック扱いを避けるため） */}
          {sidebarAd && (
            <HiddenFromOwner>
              <Box sx={{ mt: 3, display: { xs: "none", sm: "block" } }}>{sidebarAd}</Box>
            </HiddenFromOwner>
          )}
        </Box>
      </Box>
    </Box>
  </Container>
  </ProjectViewerProvider>
  );
}
