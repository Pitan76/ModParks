"use client";

import Alert from "@mui/material/Alert";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import VersionUploadForm from "@/components/project/VersionUploadForm";
import UserPageData from "@/components/pages/UserPageData";

/** 表示データはブラウザが API から取る（ページは静的に書き出す）。slug は URL のパスから読む */
export default function NewVersionView() {
  const t = useTranslations("Project");
  const { slug } = useParams<{ slug: string }>();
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
