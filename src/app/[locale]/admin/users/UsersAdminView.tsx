"use client";

import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import AdminPageData from "@/components/admin/pages/AdminPageData";
import PaginationControls from "@/components/ui/PaginationControls";
import UsersClient from "./UsersClientLazy";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function UsersAdminView() {
  const t = useTranslations("Admin.users");
  return (
    <AdminPageData page="users">
      {(d) => (
        <>
          <Typography variant="h4" sx={{ mb: 4, fontWeight: "bold" }}>{t("title")}</Typography>
          <UsersClient users={d.users} tabIndex={d.tabIndex} activeCount={d.activeCount} deletedCount={d.deletedCount} />
          {d.totalCount > 0 && <PaginationControls totalCount={d.totalCount} currentPage={d.page} currentLimit={d.limit} sx={{ mt: 3 }} />}
        </>
      )}
    </AdminPageData>
  );
}
