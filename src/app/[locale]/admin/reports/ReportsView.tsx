"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import { useLocale, useTranslations } from "next-intl";
import type { AdminPageData as Data } from "@modparks/core/admin/pages";
import AdminPageData from "@/components/admin/pages/AdminPageData";
import ReportActions, { type ReportTarget } from "@/components/admin/ReportActions";
import PaginationControls from "@/components/ui/PaginationControls";
import ReportTargetInfo from "./ReportTargetInfo";

type ReportRow = Data<"reports">["reports"][number];

const STATUS_COLORS: Record<string, "warning" | "success" | "default"> = { pending: "warning", resolved: "success", dismissed: "default" };

/** 通報の種類から、取れる措置の対象を決める */
function reportTarget({ report, project, idea, comment, reportedUser }: ReportRow): ReportTarget {
  if (report.targetType === "project" && project?.id) return { kind: "post", id: project.id };
  if (report.targetType === "idea" && idea?.id) return { kind: "post", id: idea.id };
  if (report.targetType === "comment" && comment?.id) return { kind: "comment", id: comment.id };
  if (report.targetType === "user" && reportedUser?.id) return { kind: "user", id: reportedUser.id };
  return null;
}

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function ReportsView() {
  const tAdmin = useTranslations("Admin");
  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 800, mb: 4 }}>{tAdmin("reports.listTitle")}</Typography>
      <AdminPageData page="reports">
        {(d) => (
          <>
            <Stack spacing={2}>
              {d.reports.length === 0 && <Typography color="text.secondary">{tAdmin("reports.noReports")}</Typography>}
              {d.reports.map((row) => <ReportCard key={row.report.id} row={row} />)}
            </Stack>
            {d.totalCount > 0 && <PaginationControls totalCount={d.totalCount} currentPage={d.page} currentLimit={d.limit} sx={{ mt: 4 }} />}
          </>
        )}
      </AdminPageData>
    </Box>
  );
}

function ReportCard({ row }: { row: ReportRow }) {
  const tAdmin = useTranslations("Admin");
  const locale = useLocale();
  const { report, reporter } = row;
  return (
    <Card id={`report-card-${report.id}`}>
      <CardContent>
        <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 2 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap", mb: 1 }}>
              <Chip label={tAdmin(`reports.reasons.${report.reason}`)} color="error" size="small" />
              <Chip label={tAdmin(`reports.status.${report.status}`)} color={STATUS_COLORS[report.status]} size="small" variant="outlined" />
              <Typography variant="caption" color="text.disabled">{new Date(report.createdAt).toLocaleDateString(locale)}</Typography>
            </Box>
            <ReportTargetInfo row={row} />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              {tAdmin("reports.reporter", { name: reporter?.displayName ?? reporter?.username ?? "Unknown" })}
            </Typography>
            {report.detail && (
              <Typography variant="body2" color="text.secondary"
                sx={{ mt: 1, p: 1.5, bgcolor: "background.default", borderRadius: 1, border: "1px solid", borderColor: "divider" }}>
                {report.detail}
              </Typography>
            )}
          </Box>
          {report.status === "pending" && <ReportActions reportId={report.id} target={reportTarget(row)} />}
        </Box>
      </CardContent>
    </Card>
  );
}
