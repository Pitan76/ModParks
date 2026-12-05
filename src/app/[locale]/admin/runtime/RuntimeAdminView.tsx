"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import AdminPageData from "@/components/admin/pages/AdminPageData";
import FeatureSwitchList from "@/components/admin/FeatureSwitchList";
import RuntimeModePanel from "@/components/admin/RuntimeModePanel";
import SnapshotPanel from "@/components/admin/SnapshotPanel";

/** 運用モードと機能スイッチ。表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function RuntimeAdminView() {
  const t = useTranslations("Admin.runtime");
  return (
    <AdminPageData page="runtime">
      {(d) => {
        const disabled = Object.values(d.features).filter((state) => !state.enabled).length;
        return (
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800, mb: 1 }}>{t("title")}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            {t("description")}
          </Typography>

          {disabled > 0 && (
            <Alert severity="warning" sx={{ mb: 3 }}>{t("disabledCount", { count: disabled })}</Alert>
          )}

          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>{t("modeTitle")}</Typography>
              <RuntimeModePanel
                current={d.mode}
                effective={d.effective}
              />
            </CardContent>
          </Card>

          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>{t("featuresTitle")}</Typography>
              <FeatureSwitchList initial={d.features} />
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>{t("snapshotTitle")}</Typography>
              <SnapshotPanel />
            </CardContent>
          </Card>
        </Box>
  
        );
      }}
    </AdminPageData>
  );
}
