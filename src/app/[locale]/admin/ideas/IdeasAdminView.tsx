"use client";

import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import AdminPageData from "@/components/admin/pages/AdminPageData";
import IdeasClient from "./IdeasClientLazy";
import PaginationControls from "@/components/ui/PaginationControls";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function IdeasAdminView() {
  const t = useTranslations("Admin.ideas");
  return (
    <AdminPageData page="ideas">
      {(d) => (
        <>
          <Typography variant="h4" sx={{ mb: 4, fontWeight: "bold" }}>{t("title")}</Typography>
          <IdeasClient ideas={d.ideas} />
          {d.totalCount > 0 && <PaginationControls totalCount={d.totalCount} currentPage={d.page} currentLimit={d.limit} sx={{ mt: 3 }} />}
        </>
      )}
    </AdminPageData>
  );
}
