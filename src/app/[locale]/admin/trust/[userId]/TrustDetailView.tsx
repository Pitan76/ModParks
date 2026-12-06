"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { useLocationSegment } from "@/lib/hooks/useLocationSegment";
import PageLoading from "@/components/ui/PageLoading";
import { useLocale, useTranslations } from "next-intl";
import type { TrustDetail } from "@modparks/core/trust/adminQueries";
import type { TrustTier } from "@modparks/core/db/schema";
import AdminPageData from "@/components/admin/pages/AdminPageData";
import TrustEventTable from "@/components/admin/TrustEventTable";
import TrustActionsPanel from "@/components/admin/TrustActionsPanel";
import { TIER_COLORS } from "@/components/admin/trustTierColors";

/** 表示データはブラウザが API から取る（ページは静的に書き出す）。userId は URL のパスから読む */
export default function TrustDetailView() {
  const t = useTranslations("Admin");
  // 未生成の値は空の画面（_）で返るため、ルートの params ではなく実際の URL から読む
  const userId = useLocationSegment("trust");
  if (!userId) return <PageLoading />;
  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 800, mb: 1 }}>{t("trust.detail.title")}</Typography>
      <AdminPageData page="trustDetail" params={{ userId }}>
        {({ detail, derived }) => detail && derived
          ? <DetailBody detail={detail} derived={derived} />
          : <Alert severity="warning">{t("trust.detail.notFound")}</Alert>}
      </AdminPageData>
    </Box>
  );
}

function DetailBody({ detail, derived }: { detail: TrustDetail; derived: TrustTier }) {
  const t = useTranslations("Admin");
  const locale = useLocale();
  const name = detail.displayName ? `${detail.displayName} (${detail.username ?? detail.userId})` : (detail.username ?? detail.email ?? detail.userId);
  return (
    <>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        {name}{detail.email && ` - ${detail.email}`}
      </Typography>
      <ScoreSummary detail={detail} />
      {/* 上書き中は、スコアからの導出値と食い違っていることを必ず見せる */}
      {detail.tierOverride && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {t("trust.detail.overrideNotice", { derived: t(`trust.filters.${derived}`) })}
          {detail.tierOverrideUntil && <> {t("trust.detail.overrideUntil", { date: detail.tierOverrideUntil.toLocaleString(locale) })}</>}
        </Alert>
      )}
      {detail.frozen && <Alert severity="info" sx={{ mb: 2 }}>{t("trust.detail.frozenNotice")}</Alert>}
      <TrustActionsPanel userId={detail.userId} frozen={detail.frozen} tierOverride={detail.tierOverride} />
      <Divider sx={{ my: 3 }} />
      <Typography variant="h6" sx={{ fontWeight: 700 }}>{t("trust.detail.ledger")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t("trust.detail.ledgerHint")}</Typography>
      <TrustEventTable events={detail.events} locale={locale} userId={detail.userId} />
    </>
  );
}

function ScoreSummary({ detail }: { detail: TrustDetail }) {
  const t = useTranslations("Admin");
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
      <Box sx={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
        <Box>
          <Typography variant="caption" color="text.secondary">{t("trust.detail.score")}</Typography>
          <Typography variant="h5" sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{detail.score}</Typography>
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary">{t("trust.detail.tier")}</Typography>
          <Box sx={{ mt: 0.5 }}><Chip label={t(`trust.filters.${detail.tier}`)} color={TIER_COLORS[detail.tier]} /></Box>
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary">
            {detail.toNextTier === null ? t("trust.detail.maxTier") : t("trust.detail.toNextTier", { points: detail.toNextTier })}
          </Typography>
        </Box>
      </Box>
    </Paper>
  );
}
