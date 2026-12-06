"use client";

import { useLocale, useTranslations } from "next-intl";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import AddIcon from "@mui/icons-material/Add";
import LinkButton from "@/components/ui/LinkButton";
import SettingsLink from "@/components/ui/SettingsLink";
import UserPageData from "@/components/pages/UserPageData";
import StatsGrid from "./StatsGrid";
import DashboardMain from "./DashboardMain";
import DashboardSidebar from "./DashboardSidebar";
import DashboardCharts from "./DashboardCharts";

/** 表示データはブラウザが API から取る（ページは静的に書き出す）。見出しと作成ボタンはデータを待たずに出す */
export default function DashboardView() {
  const locale = useLocale();
  return (
    <Container maxWidth="xl" sx={{ py: { xs: 3, md: 6 }, px: { xs: 2, sm: 3 } }}>
      <DashboardHeader />

      <UserPageData page="dashboard" params={{ locale }}>
        {(data) => (
          <>
            <StatsGrid totalProjects={data.stats.totalProjects} totalDownloads={data.stats.totalDownloads}
              favorites={data.favoriteCount} comments={data.totalComments} />
            <DashboardCharts charts={data.charts} />
            <Grid container spacing={{ xs: 3, md: 4 }}>
              <DashboardMain locale={locale} recentProjects={data.recentProjects} myIdeas={data.myIdeas} />
              <DashboardSidebar locale={locale} latestComments={data.latestComments} topFavorites={data.topFavorites} />
            </Grid>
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
    <Box
      sx={{
        display: "flex",
        flexDirection: { xs: "column", sm: "row" },
        justifyContent: "space-between",
        alignItems: { xs: "stretch", sm: "center" },
        mb: 4,
        gap: 2,
      }}
    >
      <Typography variant="h4" sx={{ fontWeight: 900, fontSize: { xs: "1.75rem", sm: "2.125rem" } }}>
        {t("title")}
      </Typography>
      <Box sx={{ display: "flex", gap: { xs: 1, sm: 2 }, flexWrap: "wrap", alignItems: "center" }}>
        <SettingsLink href="/settings/rewards" label={tNav("rewards")} sx={{ color: "text.secondary" }} />
        <LinkButton
          href="/ideas/new"
          variant="outlined"
          color="primary"
          startIcon={<AddIcon />}
          sx={{ flex: { xs: 1, sm: "none" }, borderRadius: 2, px: { xs: 2, sm: 3 }, fontWeight: "bold", textTransform: "none", whiteSpace: "nowrap" }}
        >
          {t("newIdea")}
        </LinkButton>
        <LinkButton
          href="/projects/new"
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          sx={{ flex: { xs: 1, sm: "none" }, borderRadius: 2, px: { xs: 2, sm: 3 }, fontWeight: "bold", textTransform: "none", whiteSpace: "nowrap" }}
        >
          {tNav("newProject")}
        </LinkButton>
      </Box>
    </Box>
  );
}
