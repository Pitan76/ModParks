"use client";

import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Alert from "@mui/material/Alert";
import { useTranslations } from "next-intl";
import UserPageData from "@/components/pages/UserPageData";
import ProfileForm from "./ProfileForm";

/** 表示データはブラウザが API から取る（ページは静的に書き出す）。未ログインなら RequireLogin がログインへ送る */
export default function ProfileEditView() {
  const t = useTranslations("Profile");
  return (
    <>
      <Typography variant="h4" sx={{ fontWeight: 800, mb: 4 }}>
        {t("title")}
      </Typography>
      <UserPageData page="profileEdit">
        {(data) => data ? (
          <Card>
            <CardContent sx={{ p: 3 }}>
              <ProfileForm initialData={data} labels={{ displayName: t("displayName"), bio: t("bio") }} />
            </CardContent>
          </Card>
        ) : <Alert severity="warning">{t("notFound")}</Alert>}
      </UserPageData>
    </>
  );
}
