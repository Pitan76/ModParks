"use client";

import { useLocale, useTranslations } from "next-intl";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import AddIcon from "@mui/icons-material/Add";
import LinkButton from "@/components/ui/LinkButton";
import SettingsLink from "@/components/ui/SettingsLink";
import UserPageData from "@/components/pages/UserPageData";
import StatsGrid from "./StatsGrid";
import DashboardMain from "./DashboardMain";
import DashboardSidebar from "./DashboardSidebar";
import DashboardCharts from "./DashboardCharts";

/** 本文と右の列を横に並べるのに必要な本文の幅(px) */
const TWO_COLUMN_MIN_WIDTH = 1000;

/** 表示データはブラウザが API から取る（ページは静的に書き出す）。見出しと作成ボタンはデータを待たずに出す */
export default function DashboardView() {
  const locale = useLocale();
  return (
    // 左のナビゲーションの開閉で本文の幅が変わるため、段組みは画面幅ではなく本文の幅（コンテナクエリ）で決める
    <Container maxWidth="xl" sx={{ py: { xs: 3, md: 6 }, px: { xs: 2, sm: 3 }, containerType: "inline-size" }}>
      <DashboardHeader />

      <UserPageData page="dashboard" params={{ locale }}>
        {(data) => (
          <>
            <StatsGrid totalProjects={data.stats.totalProjects} totalDownloads={data.stats.totalDownloads}
              favorites={data.favoriteCount} comments={data.totalComments} />
            <DashboardCharts charts={data.charts} />
            <Box
              sx={{
                display: "grid",
                gap: { xs: 3, md: 4 },
                gridTemplateColumns: "minmax(0, 1fr)",
                [`@container (min-width: ${TWO_COLUMN_MIN_WIDTH}px)`]: { gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)" },
              }}
            >
              <DashboardMain locale={locale} recentProjects={data.recentProjects} myIdeas={data.myIdeas} />
              <DashboardSidebar locale={locale} latestComments={data.latestComments} topFavorites={data.topFavorites} />
            </Box>
          </>
        )}
      </UserPageData>
    </Container>
  );
}

/** 見出しと、報酬・作成への入口 */
function DashboardHeader() {
  const t = useTranslations("Dashboard");
  const tNav = useTranslations("Nav");
  return (
    // 左のナビゲーションの開閉で本文の幅が変わるため、画面幅の段階ではなく折り返しで並びを決める
    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", mb: 4, gap: 2 }}>
      <Typography variant="h4" sx={{ fontWeight: 900, fontSize: { xs: "1.75rem", sm: "2.125rem" }, whiteSpace: "nowrap" }}>
        {t("title")}
      </Typography>
      <Box sx={{ display: "flex", gap: { xs: 1, sm: 2 }, flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end" }}>
        <SettingsLink href="/settings/rewards" label={tNav("rewards")} sx={{ color: "text.secondary" }} />
        <LinkButton
          href="/ideas/new"
          variant="outlined"
          color="primary"
          startIcon={<AddIcon />}
          sx={{ borderRadius: 2, px: { xs: 2, sm: 3 }, fontWeight: "bold", textTransform: "none", whiteSpace: "nowrap" }}
        >
          {t("newIdea")}
        </LinkButton>
        <LinkButton
          href="/projects/new"
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          sx={{ borderRadius: 2, px: { xs: 2, sm: 3 }, fontWeight: "bold", textTransform: "none", whiteSpace: "nowrap" }}
        >
          {tNav("newProject")}
        </LinkButton>
      </Box>
    </Box>
  );
}
