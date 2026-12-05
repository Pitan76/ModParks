"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Divider from "@mui/material/Divider";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import RewardOptInSwitch from "@/components/reward/RewardOptInSwitch";
import PointHistoryTable from "@/components/reward/PointHistoryTable";
import SectionData from "./SectionData";

/** クリエイター還元の残高・参加・履歴。中身は以前のページ（サーバーコンポーネント）と同じ */
export default function RewardsSettingsView() {
  const t = useTranslations("CreatorReward");
  return (
    <SectionData section="rewards" title={t("title")}>
      {(data) => (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 4, mt: -2 }}>
            {t("description")}
          </Typography>

          {!data.creatorRewardEnabled && (
            <Alert severity="info" sx={{ mb: 3 }}>{t("featureDisabled")}</Alert>
          )}

          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="overline" color="text.secondary">{t("balance")}</Typography>
              <Typography variant="h3" sx={{ fontWeight: 700 }}>
                {t("points", { count: data.balance.balance })}
              </Typography>

              <Divider sx={{ my: 2 }} />

              <Box sx={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                    {t("lifetimeEarned")}
                  </Typography>
                  <Typography variant="h6">{data.balance.lifetimeEarned}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                    {t("lifetimeSpent")}
                  </Typography>
                  <Typography variant="h6">{data.balance.lifetimeSpent}</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>

          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>{t("participation")}</Typography>
              <RewardOptInSwitch initialOptIn={data.optIn} />
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>{t("history")}</Typography>
              <PointHistoryTable transactions={data.transactions} />
            </CardContent>
          </Card>
        </>
      )}
    </SectionData>
  );
}
