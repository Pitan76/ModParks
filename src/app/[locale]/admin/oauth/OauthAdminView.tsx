"use client";

import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import AdminPageData from "@/components/admin/pages/AdminPageData";
import OauthClient, { type OAuthClientData } from "./OauthClient";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function OauthAdminView() {
  const t = useTranslations("Admin.oauth");
  return (
    <AdminPageData page="oauth">
      {(d) => (
        <>
          <Typography variant="h4" sx={{ mb: 4, fontWeight: "bold" }}>{t("title")}</Typography>
          <OauthClient clients={d.clients as OAuthClientData[]} />
        </>
      )}
    </AdminPageData>
  );
}
