"use client";

import Alert from "@mui/material/Alert";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { useLocationSegment } from "@/lib/hooks/useLocationSegment";
import PageLoading from "@/components/ui/PageLoading";
import { useTranslations } from "next-intl";
import VersionUploadForm from "@/components/project/VersionUploadForm";
import UserPageData from "@/components/pages/UserPageData";

/** 表示データはブラウザが API から取る（ページは静的に書き出す）。slug は URL のパスから読む */
export default function NewVersionView() {
  const t = useTranslations("Project");
  // 未生成の値は空の画面（_）で返るため、ルートの params ではなく実際の URL から読む
  const slug = useLocationSegment("projects");
  if (!slug) return <PageLoading />;
  return (
    <Container maxWidth="md" sx={{ py: 5 }}>
      <Typography variant="h4" sx={{ fontWeight: 800, mb: 4 }}>{t("uploadNewVersion")}</Typography>
      <UserPageData page="newVersion" params={{ slug }}>
        {(d) => d
          ? <VersionUploadForm {...d.uploadContext} previousSettings={d.previousSettings} />
          : <Alert severity="warning">{t("notFound")}</Alert>}
      </UserPageData>
    </Container>
  );
}
