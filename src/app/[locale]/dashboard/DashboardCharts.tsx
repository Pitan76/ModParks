"use client";

import Grid from "@mui/material/Grid";
import { useLocale, useTranslations } from "next-intl";
import ChartCard from "@/components/charts/ChartCard";
import GroupedBarChart from "@/components/charts/GroupedBarChart";
import { OTHER_PROJECTS_SERIES } from "@modparks/core/pages/user/series";
import type { UserPageData } from "@modparks/core/pages/user";
import DownloadPanel from "./DownloadPanel";

type Charts = UserPageData<"dashboard">["charts"];

/** ダウンロード・閲覧・リワードの推移をグラフで見せるダッシュボードのセクション */
export default function DashboardCharts({ charts }: { charts: Charts }) {
  const t = useTranslations("Dashboard.charts");
  const locale = useLocale();
  const { trend, projectSeries, rewards, rewardMonths, creatorRewardEnabled } = charts;
  // 上位以外をまとめた系列は API が印だけ返すので、ここで表示言語の文言にする
  const names = projectSeries.names.map((n) => (n === OTHER_PROJECTS_SERIES ? t("otherProjects") : n));
  const monthFormat = new Intl.DateTimeFormat(locale, { year: "2-digit", month: "short", timeZone: "UTC" });

  return (
    <>
      <DownloadPanel trend={trend} projectSeries={{ ...projectSeries, names }} />
      {creatorRewardEnabled && (
        <Grid container spacing={{ xs: 3, md: 4 }} sx={{ mb: { xs: 3, md: 4 } }}>
          <Grid size={12}>
            <ChartCard title={t("rewardTrend", { months: rewardMonths })}>
              <GroupedBarChart
                labels={rewards.map((r) => monthFormat.format(new Date(`${r.period}-01T00:00:00Z`)))}
                series={[
                  { key: "earned", label: t("earned"), values: rewards.map((r) => r.earned) },
                  { key: "spent", label: t("spent"), values: rewards.map((r) => r.spent) },
                ]}
                emptyText={t("noData")}
                errorText={t("loadError")}
              />
            </ChartCard>
          </Grid>
        </Grid>
      )}
    </>
  );
}
