"use client";

import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import BatchImportClient from "@/components/project/BatchImportClientLazy";
import UserPageData from "@/components/pages/UserPageData";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function ImportProjectsView() {
  const t = useTranslations("Project");
  return (
    <Container maxWidth="md" sx={{ py: 5 }}>
      <Typography variant="h4" component="h1" sx={{ fontWeight: 800, mb: 4 }}>{t("batchImportTitle")}</Typography>
      <UserPageData page="importProjects">
        {(d) => <BatchImportClient hasModrinthKey={d.hasModrinthKey} hasCurseForgeKey={d.hasCurseForgeKey} hasCurseForgeProject={d.hasCurseForgeKey} />}
      </UserPageData>
    </Container>
  );
}
