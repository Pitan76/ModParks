import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import { getAdminDb } from "@/lib/auth-helpers";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/lib/i18n/routing";
import { getReports, getReportsCount } from "@/lib/actions/report";
import ReportActions, { type ReportTarget } from "@/components/admin/ReportActions";
import PaginationControls from "@/components/ui/PaginationControls";
import { redirect } from "@/lib/i18n/routing";

const ADMIN_REPORTS_PER_PAGE = 20;

interface AdminReportsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string; limit?: string }>;
}

/** 通報の種類から、取れる措置の対象を決める */
function reportTarget(type: string, projectId?: string | null, ideaId?: string | null, commentId?: string | null, userId?: string | null): ReportTarget {
  if (type === "project" && projectId) return { kind: "post", id: projectId };
  if (type === "idea" && ideaId) return { kind: "post", id: ideaId };
  if (type === "comment" && commentId) return { kind: "comment", id: commentId };
  if (type === "user" && userId) return { kind: "user", id: userId };
  return null;
}

export default async function AdminReportsPage({ params, searchParams }: AdminReportsPageProps) {
  const { locale } = await params;
  const { page: pageStr, limit: limitStr } = await searchParams;
  setRequestLocale(locale);

  try {
    await getAdminDb();
  } catch (e) {
    redirect({ href: "/", locale: locale });
  }

  const tAdmin = await getTranslations("Admin");

  const page = Math.max(1, parseInt(pageStr as string) || 1);
  const limit = Math.min(Math.max(parseInt(limitStr as string) || ADMIN_REPORTS_PER_PAGE, 10), 100);
  const offset = (page - 1) * limit;

  const [reports, totalCount] = await Promise.all([
    getReports({ limit, offset }),
    getReportsCount(),
  ]);

  const reasonLabels: Record<string, string> = {
    copyright:  tAdmin("reports.reasons.copyright"),
    malware:    tAdmin("reports.reasons.malware"),
    spam:       tAdmin("reports.reasons.spam"),
    harassment: tAdmin("reports.reasons.harassment"),
    other:      tAdmin("reports.reasons.other"),
  };

  const statusColors: Record<string, "warning" | "success" | "default"> = {
    pending:   "warning",
    resolved:  "success",
    dismissed: "default",
  };

  const statusLabels: Record<string, string> = {
    pending:   tAdmin("reports.status.pending"),
    resolved:  tAdmin("reports.status.resolved"),
    dismissed: tAdmin("reports.status.dismissed"),
  };

  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 800,  mb: 4  }}>
        {tAdmin("reports.listTitle")}
      </Typography>

      <Stack spacing={2}>
        {reports.length === 0 && (
          <Typography color="text.secondary">{tAdmin("reports.noReports")}</Typography>
        )}
        {reports.map(({ report, project, idea, comment, reportedUser, reporter }) => {
          const renderTargetInfo = () => {
            if (report.targetType === "project" && project?.id) {
              return (
                <Box sx={{ mt: 2, display: "flex", gap: 2, alignItems: "center" }}>
                  <Typography variant="body2" color="text.secondary">
                    {tAdmin("reports.project", { name: project.name })}
                  </Typography>
                  <Link href={`/projects/${project.slug}`} style={{ fontSize: "0.875rem" }}>
                    Link
                  </Link>
                </Box>
              );
            }

            if (report.targetType === "idea" && idea?.id) {
              return (
                <Box sx={{ mt: 2, display: "flex", gap: 2, alignItems: "center" }}>
                  <Typography variant="body2" color="text.secondary">
                    {tAdmin("reports.idea", { name: idea.name })}
                  </Typography>
                  <Link href={`/ideas/${idea.id}`} style={{ fontSize: "0.875rem" }}>
                    Link
                  </Link>
                </Box>
              );
            }

            if (report.targetType === "comment" && comment?.id && comment.content) {
              const postLink = comment.postKind === "project"
                ? `/projects/${comment.postSlug ?? ""}`
                : `/ideas/${comment.postId ?? ""}`;
              const displayContent = comment.content.length > 50
                ? comment.content.substring(0, 50) + "..."
                : comment.content;
              return (
                <Box sx={{ mt: 2 }}>
                  <Box sx={{ display: "flex", gap: 2, alignItems: "center" }}>
                    <Typography variant="body2" color="text.secondary">
                      {tAdmin("reports.comment", { content: displayContent })}
                    </Typography>
                    <Link href={postLink} style={{ fontSize: "0.875rem" }}>
                      Link
                    </Link>
                  </Box>
                  <Typography variant="caption" color="text.disabled" sx={{ mt: 0.5, display: "block" }}>
                    Parent: {comment.postTitle ?? "Unknown"} ({comment.postKind ?? "Unknown"})
                  </Typography>
                </Box>
              );
            }

            if (report.targetType === "user" && reportedUser?.id) {
              return (
                <Box sx={{ mt: 2, display: "flex", gap: 2, alignItems: "center" }}>
                  <Typography variant="body2" color="text.secondary">
                    {tAdmin("reports.user", { name: reportedUser.displayName ?? reportedUser.username ?? "Unknown" })}
                  </Typography>
                  <Link href={`/profile/${reportedUser.username}`} style={{ fontSize: "0.875rem" }}>
                    Link
                  </Link>
                </Box>
              );
            }

            return null;
          };

          return (
            <Card key={report.id} id={`report-card-${report.id}`}>
              <CardContent>
                <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 2 }}>
                  {/* 左: 通報情報 */}
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap", mb: 1 }}>
                      <Chip
                        label={reasonLabels[report.reason]}
                        color="error"
                        size="small"
                      />
                      <Chip
                        label={statusLabels[report.status]}
                        color={statusColors[report.status]}
                        size="small"
                        variant="outlined"
                      />
                      <Typography variant="caption" color="text.disabled">
                        {new Date(report.createdAt).toLocaleDateString("ja-JP")}
                      </Typography>
                    </Box>

                    {renderTargetInfo()}

                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                      {tAdmin("reports.reporter", { name: reporter?.displayName ?? reporter?.username ?? "Unknown" })}
                    </Typography>

                    {report.detail && (
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{
                          mt: 1,
                          p: 1.5,
                          bgcolor: "background.default",
                          borderRadius: 1,
                          border: "1px solid",
                          borderColor: "divider",
                        }}
                      >
                        {report.detail}
                      </Typography>
                    )}
                  </Box>

                  {/* 右: アクション */}
                  {report.status === "pending" && (
                    <ReportActions reportId={report.id} target={reportTarget(report.targetType, project?.id, idea?.id, comment?.id, reportedUser?.id)} />
                  )}
                </Box>
              </CardContent>
            </Card>
          );
        })}
      </Stack>

      {totalCount > 0 && (
        <PaginationControls totalCount={totalCount} currentPage={page} currentLimit={limit} sx={{ mt: 4 }} />
      )}
    </Box>
  );
}
