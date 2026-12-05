"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import AdminPageData from "@/components/admin/pages/AdminPageData";
import AppealCard from "@/components/admin/AppealCard";
import StatusFilterTabs from "@/components/admin/StatusFilterTabs";

const FILTERS = ["pending", "approved", "rejected", "all"] as const;

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function AppealsAdminView() {
  const tAdmin = useTranslations("Admin");
  return (
    <AdminPageData page="appeals">
      {(d) => (
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800, mb: 4 }}>{tAdmin("appeals.listTitle")}</Typography>
          <StatusFilterTabs
            basePath="/admin/appeals"
            active={d.filter}
            options={FILTERS.map((value) => ({ value, label: tAdmin(`appeals.filters.${value}`), count: d.counts[value] }))}
          />
          <Stack spacing={2}>
            {d.appeals.length === 0 && <Typography color="text.secondary">{tAdmin("appeals.empty")}</Typography>}
            {d.appeals.map((row) => <AppealCard key={row.appeal.id} row={row} />)}
          </Stack>
        </Box>
      )}
    </AdminPageData>
  );
}
