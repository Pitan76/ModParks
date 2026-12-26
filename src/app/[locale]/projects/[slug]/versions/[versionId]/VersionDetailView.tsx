"use client";

import VersionDependencies from "@/components/project/VersionDependencies";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Breadcrumb from "@/components/ui/Breadcrumb";
import Stack from "@mui/material/Stack";
import DownloadIcon from "@mui/icons-material/Download";
import CalendarTodayIcon from "@mui/icons-material/CalendarToday";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import EditIcon from "@mui/icons-material/Edit";
import { getLoaderInfo } from "@/lib/loaders";
import ReleaseChannelChip from "@/components/project/ReleaseChannelChip";
import FileHashChip from "@/components/project/FileHashChip";
import { ProjectViewerProvider, EditorOnly, DownloadableFor, type ViewerFreshness } from "@/components/project/viewer/ProjectViewer";
import { ViewerScanBanner } from "@/components/project/viewer/ProjectViewerParts";
import MarkdownRenderer from "@/components/ui/MarkdownRenderer";
import LinkButton from "@/components/ui/LinkButton";
import { formatBytes, toStringArray } from "@modparks/core/utils/format";
import { buildVersionDownloadUrl } from "@modparks/core/utils/downloadUrl";
import { useTranslations } from "next-intl";
import type { VersionDetailData } from "@modparks/core/pages/public/versionDetail";

/** バージョン詳細ページの本文。ビルド時のデータでも、HTML の無いページで API から取ったデータでも同じ見た目で描く */
export default function VersionDetailView({ data, locale, freshness }: {
  data: VersionDetailData;
  locale: string;
  /** 書き出した HTML から描くときだけ渡す（VersionDetailLive） */
  freshness?: ViewerFreshness;
}) {
  const t = useTranslations("Project");
  const tCommon = useTranslations("Common");
  const tVersion = useTranslations("Version");
  const { project, version, appeal, dependencies } = data;
  const parsedLoaders = toStringArray(version.loaders);
  const parsedMcVersions = toStringArray(version.mcVersions);
  const dateStr = new Date(typeof version.createdAt === "number" ? version.createdAt * 1000 : version.createdAt).toLocaleDateString(locale);

  return (
    <ProjectViewerProvider projectId={project.id} versionId={version.id} recordView={false} freshness={freshness}>
    <Container maxWidth="md" sx={{ pt: 1, pb: 3 }}>
      <Breadcrumb
        items={[
          { label: tCommon("projects"), href: "/projects" },
          { label: project.title, href: `/projects/${project.slug}` },
          { label: t("versions"), href: `/projects/${project.slug}?tab=files` },
          { label: `v${version.versionNumber}` },
        ]}
      />

      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
        <LinkButton
          href={`/projects/${project.slug}?tab=files`}
          startIcon={<ArrowBackIcon />}
          sx={{ color: "text.secondary" }}
        >
          {tCommon("back")}
        </LinkButton>

        <EditorOnly>
          <LinkButton
            href={`/projects/${project.slug}/edit?tab=files&editVersionId=${version.id}`}
            startIcon={<EditIcon />}
            variant="outlined"
            size="small"
          >
            {t("editVersion")}
          </LinkButton>
        </EditorOnly>
      </Box>

      <ViewerScanBanner
        versionId={version.id}
        scanStatus={version.scanStatus}
        appealStatus={appeal?.status || null}
        reviewNote={appeal?.reviewNote || null}
      />

      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent sx={{ p: { xs: 2, md: 3 } }}>
          <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" }, mb: 2.5, gap: 2 }}>
            <Box>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mb: 1 }}>
                <Typography variant="h4" component="h1" sx={{ fontWeight: 800 }}>
                  v{version.versionNumber}
                </Typography>
                <ReleaseChannelChip channel={version.releaseChannel} size="medium" />
              </Stack>
              <Stack direction="row" spacing={2} sx={{ color: "text.secondary", alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                  <CalendarTodayIcon sx={{ fontSize: 16 }} />
                  <Typography variant="body2" suppressHydrationWarning>{dateStr}</Typography>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                  <DownloadIcon sx={{ fontSize: 16 }} />
                  <Typography variant="body2">{version.downloads.toLocaleString()} {tCommon("downloads")}</Typography>
                </Box>
                {version.fileSize && (
                  <Typography variant="body2">{formatBytes(version.fileSize)}</Typography>
                )}
              </Stack>
              <Box sx={{ mt: 1 }}>
                <FileHashChip sha256={version.fileSha256} />
              </Box>
            </Box>

            <DownloadableFor malicious={version.scanStatus === "malicious"}>
              <Button
                variant="contained"
                size="large"
                startIcon={<DownloadIcon />}
                href={buildVersionDownloadUrl(version.id)}
                sx={{ py: 1.5, px: 4, borderRadius: 2, fontWeight: 700, width: { xs: "100%", sm: "auto" } }}
              >
                {t("download")}
              </Button>
            </DownloadableFor>
          </Box>

          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 1, color: "text.secondary", fontWeight: 600 }}>{t("table.platformMcVersion")}</Typography>
            <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
              {parsedLoaders.map((l) => {
                const info = getLoaderInfo(l);
                return <Chip key={l} label={info.name} size="small" color={info.color} icon={info.icon} />;
              })}
              {parsedMcVersions.map((mc) => (
                <Chip key={mc} label={mc} size="small" variant="outlined" sx={{ borderColor: "divider" }} />
              ))}
            </Box>
          </Box>

          {dependencies.length > 0 && (
            <Box sx={{ mb: 3 }}>
              <VersionDependencies dependencies={dependencies} />
            </Box>
          )}

          {version.changelog ? (
            <Box sx={{ mt: 3, pt: 3, borderTop: "1px solid", borderColor: "divider" }}>
              <Typography variant="h6" sx={{ mb: 2, fontWeight: 700 }}>{tVersion("fields.changelog")}</Typography>
              <MarkdownRenderer content={version.changelog} />
            </Box>
          ) : (
            <Box sx={{ mt: 3, pt: 3, borderTop: "1px solid", borderColor: "divider" }}>
              <Typography color="text.secondary">No changelog provided.</Typography>
            </Box>
          )}
        </CardContent>
      </Card>
    </Container>
    </ProjectViewerProvider>
  );
}
