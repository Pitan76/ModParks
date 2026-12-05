"use client";

import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import AdminPageData from "@/components/admin/pages/AdminPageData";
import ChreeIdMigrationClient from "./ChreeIdMigrationClient";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function ChreeIdAdminView() {
  const t = useTranslations("Admin.chreeid");
  return (
    <AdminPageData page="chreeid">
      {(d) => (
        <>
          <Typography variant="h4" sx={{ mb: 4, fontWeight: "bold" }}>{t("title")}</Typography>
          <ChreeIdMigrationClient enabled={d.enabled} total={d.total} pending={d.pending} batchSize={d.batchSize} />
        </>
      )}
    </AdminPageData>
  );
}
