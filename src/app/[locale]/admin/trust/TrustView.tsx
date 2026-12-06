"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";
import AdminPageData from "@/components/admin/pages/AdminPageData";
import TrustListTable from "@/components/admin/TrustListTable";
import StatusFilterTabs from "@/components/admin/StatusFilterTabs";
import PaginationControls from "@/components/ui/PaginationControls";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function TrustView() {
  const t = useTranslations("Admin");
  const locale = useLocale();
  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 800, mb: 1 }}>{t("trust.listTitle")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t("trust.description")}</Typography>
      {/* 数値が独り歩きして「スコアが低い人は怪しい」運用になるのを防ぐ */}
      <Alert severity="info" sx={{ mb: 3 }}>{t("trust.disclaimer")}</Alert>
      <AdminPageData page="trust">
        {(d) => (
          <>
            <Box sx={{ mb: 3 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>{t("trust.distribution")}</Typography>
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                {Object.entries(d.distribution).map(([tier, count]) => (
                  <Chip key={tier} size="small" label={`${t(`trust.filters.${tier}`)}: ${count}`} />
                ))}
              </Box>
            </Box>
            <StatusFilterTabs basePath="/admin/trust" active={d.filter}
              options={d.filters.map((value) => ({ value, label: t(`trust.filters.${value}`) }))} />
            <TrustListTable rows={d.rows} locale={locale} />
            <PaginationControls totalCount={d.totalCount} currentPage={d.page} currentLimit={d.pageSize} sx={{ mt: 3 }} />
          </>
        )}
      </AdminPageData>
    </Box>
  );
}
