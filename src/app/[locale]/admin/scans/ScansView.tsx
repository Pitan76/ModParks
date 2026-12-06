"use client";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import AdminPageData from "@/components/admin/pages/AdminPageData";
import ScanLogTable from "@/components/admin/ScanLogTable";
import StatusFilterTabs from "@/components/admin/StatusFilterTabs";
import PaginationControls from "@/components/ui/PaginationControls";

const COLUMN_KEYS = ["version", "status", "findings", "scannedAt", "appeal", "actions"] as const;

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function ScansView() {
  const tAdmin = useTranslations("Admin");
  const labels = {
    ...Object.fromEntries(COLUMN_KEYS.map((k) => [k, tAdmin(`scans.columns.${k}`)])) as Record<(typeof COLUMN_KEYS)[number], string>,
    notScanned: tAdmin("scans.notScanned"), empty: tAdmin("scans.empty"), noFindings: tAdmin("scans.noFindings"),
  };
  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 800, mb: 1 }}>{tAdmin("scans.listTitle")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>{tAdmin("scans.description")}</Typography>
      <AdminPageData page="scans">
        {(d) => (
          <>
            <StatusFilterTabs basePath="/admin/scans" active={d.filter}
              options={d.filters.map((value) => ({ value, label: tAdmin(`scans.filters.${value}`), count: d.counts[value] }))} />
            {d.topFindings.length > 0 && (
              <Box sx={{ mb: 3 }}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>{tAdmin("scans.topFindings")}</Typography>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                  {d.topFindings.map((f) => <Chip key={f.rule} label={`${f.rule} (${f.hits})`} size="small" variant="outlined" />)}
                </Box>
              </Box>
            )}
            <ScanLogTable rows={d.rows} labels={labels} />
            <PaginationControls totalCount={d.counts[d.filter] ?? 0} currentPage={d.page} currentLimit={d.pageSize} sx={{ mt: 3 }} />
          </>
        )}
      </AdminPageData>
    </Box>
  );
}
