"use client";

import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import AdminPageData from "@/components/admin/pages/AdminPageData";
import ProjectsClient from "./ProjectsClientLazy";
import PaginationControls from "@/components/ui/PaginationControls";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function ProjectsAdminView() {
  const t = useTranslations("Admin.projects");
  return (
    <AdminPageData page="projects">
      {(d) => (
        <>
          <Typography variant="h4" sx={{ mb: 4, fontWeight: "bold" }}>{t("title")}</Typography>
          <ProjectsClient projects={d.projects} />
          {d.totalCount > 0 && <PaginationControls totalCount={d.totalCount} currentPage={d.page} currentLimit={d.limit} sx={{ mt: 3 }} />}
        </>
      )}
    </AdminPageData>
  );
}
