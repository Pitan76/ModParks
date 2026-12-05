import { buildVersionDownloadUrl } from "@modparks/core/utils/downloadUrl";
import { getDatabase } from "@/lib/db";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";
import { getProjectBySlug } from "@/lib/actions/projectQuery";
import { getVersionById } from "@/lib/actions/versionQuery";
import { getVersionDependencies } from "@modparks/core/queries/dependency";
import { mergeDependencyEntries } from "@/lib/dependencies/merge";
import VersionDependencies from "@/components/project/VersionDependencies";
import { getProjectMembers } from "@/lib/actions/member";
import { auth } from "@/lib/auth";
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
import ScanStatusBanner from "@/components/project/ScanStatusBanner";
import { getLatestScanAppeal } from "@modparks/core/scan/appealQueries";
import MarkdownRenderer from "@/components/ui/MarkdownRenderer";
import LinkButton from "@/components/ui/LinkButton";
import { canonicalUrl, seoAlternates } from "@/lib/seo/canonical";
import { formatBytes, toStringArray } from "@modparks/core/utils/format";
import { isAdminSession } from "@/lib/auth/roles";

interface VersionDetailPageProps {
  params: Promise<{ locale: string; slug: string; versionId: string }>;
}

export async function generateMetadata({ params }: VersionDetailPageProps) {
  const { locale, slug, versionId } = await params;
  const [project, version, session] = await Promise.all([
    getProjectBySlug(slug),
    getVersionById(versionId),
    auth(),
  ]);

  if (!project || !version) {
    return { title: "Not Found", robots: { index: false, follow: false } };
  }

  const isOwner = session?.user?.id === project.authorId;
  const isViewable = project.visibility === "public" || project.visibility === "unlisted" || isOwner;

  if (!isViewable) {
    return { title: "Not Found", robots: { index: false, follow: false } };
  }

  const title = `${project.title} v${version.versionNumber}`;
  const description = version.changelog || `Download ${project.title} version ${version.versionNumber}`;
  const path = `/projects/${project.slug}/versions/${version.id}`;
  const url = canonicalUrl(path, locale);

  return {
    title,
    description,
    robots: project.visibility === "public" ? undefined : { index: false, follow: true },
    alternates: seoAlternates(path, locale),
    openGraph: {
      title,
      description,
      type: "article",
      url,
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export default async function VersionDetailPage({ params }: VersionDetailPageProps) {
  const { locale, slug, versionId } = await params;
  setRequestLocale(locale);

  const db = await getDatabase();
  const [project, version, session, appeal] = await Promise.all([
    getProjectBySlug(slug),
    getVersionById(versionId),
    auth(),
    getLatestScanAppeal(db, versionId),
  ]);

  if (!project || !version) notFound();

  // このバージョンに効く依存（バージョン限定 + プロジェクト全体）
  const dependencies = mergeDependencyEntries(await getVersionDependencies(db, project.id, version.id));

  let canEdit = false;
  if (session?.user) {
    const isOwner = session.user.id === project.authorId;
    const isAdmin = isAdminSession(session);
    let isMember = false;
    if (!isOwner && !isAdmin) {
      const members = await getProjectMembers(project.id);
      isMember = members.some(m => m.id === session.user.id);
    }
    canEdit = isOwner || isAdmin || isMember;
  }

  // 未公開（draft/private）は作者・メンバー・管理者のみ閲覧可。
  // public / unlisted は誰でも閲覧できる（unlisted は public と同等扱い）。
  if ((project.visibility === "draft" || project.visibility === "private") && !canEdit) {
    notFound();
  }

  const t = await getTranslations("Project");
  const tCommon = await getTranslations("Common");

  const parsedLoaders = toStringArray(version.loaders);
  const parsedMcVersions = toStringArray(version.mcVersions);
  const dateStr = new Date(typeof version.createdAt === "number" ? version.createdAt * 1000 : version.createdAt).toLocaleDateString(locale);

  return (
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

        {canEdit && (
          <LinkButton
            href={`/projects/${project.slug}/edit?tab=files&editVersionId=${version.id}`}
            startIcon={<EditIcon />}
            variant="outlined"
            size="small"
          >
            {t("editVersion")}
          </LinkButton>
        )}
      </Box>

      <ScanStatusBanner
        versionId={version.id}
        scanStatus={version.scanStatus}
        scanFindings={canEdit ? version.scanFindings : null}
        canAppeal={canEdit}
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

            {!(version.scanStatus === "malicious" && !canEdit) && (
              <Button
                variant="contained"
                size="large"
                startIcon={<DownloadIcon />}
                href={buildVersionDownloadUrl(version.id)}
                sx={{ py: 1.5, px: 4, borderRadius: 2, fontWeight: 700, width: { xs: "100%", sm: "auto" } }}
              >
                {t("download")}
              </Button>
            )}
          </Box>

          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 1, color: "text.secondary", fontWeight: 600 }}>{t("table.platformMcVersion")}</Typography>
            <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
              {parsedLoaders.map((l) => {
                const info = getLoaderInfo(l);
                return <Chip key={l} label={info.name} size="small" color={info.color as any} icon={info.icon} />;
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
              <Typography variant="h6" sx={{ mb: 2, fontWeight: 700 }}>Changelog</Typography>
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
  );
}
