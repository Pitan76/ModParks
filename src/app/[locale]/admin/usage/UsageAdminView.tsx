"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import UsageQuotaCard from "@/components/admin/UsageQuotaCard";
import UsageHistoryTable from "@/components/admin/UsageHistoryTable";
import UsageSettingsPanel from "@/components/admin/UsageSettingsPanel";
import type { AnalyticsStatus } from "@modparks/core/usage/analyticsStatus";
import { useLocale, useTranslations } from "next-intl";
import AdminPageData from "@/components/admin/pages/AdminPageData";

/** Workers の利用量。表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function UsageAdminView() {
  const t = useTranslations("Admin.usage");
  const locale = useLocale();
  return (
    <AdminPageData page="usage">
      {(d) => (
        <Box>
          <Stack direction="row" spacing={2} sx={{ alignItems: "center", mb: 1 }}>
            <Typography variant="h4" sx={{ fontWeight: 800 }}>{t("title")}</Typography>
            <Chip size="small" label={t(`plan.${d.plan}`)} color={d.plan === "free" ? "default" : "primary"} />
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            {t(`periodNote.${d.plan}`)}
          </Typography>

          {d.measurementMissing && (
            <Alert severity="warning" sx={{ mb: 3 }}>
              {t("measurementMissing")}
              <MeasurementDiagnosis t={t} locale={locale} status={d.analyticsStatus} />
            </Alert>
          )}

          {d.quotaStale && (
            <Alert severity="info" sx={{ mb: 3 }}>{t("quotaStale", { days: d.quotaRecheckDays })}</Alert>
          )}

          {d.level !== "normal" && (
            <Alert
              severity={d.level === "critical" ? "error" : d.level === "warning" ? "warning" : "info"}
              sx={{ mb: 3 }}
            >
              {t(`level.${d.level}.${d.plan}`)}
            </Alert>
          )}

          <Card sx={{ mb: 3 }}>
            <CardContent>
              <UsageQuotaCard labelKey="requests" usage={d.requests} progress={d.progress} />

              <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: "wrap", mt: 3 }}>
                <Metric label={t("ownRequests")} value={d.ownRequests} />
                <Metric
                  label={t("otherRequests")}
                  value={d.ownRequests === null ? null : Math.max(d.requests.used - d.ownRequests, 0)}
                />
                <Metric label={t("sampledRequests")} value={d.sampledRequests} />
              </Stack>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
                {t("ownNote")} {t("sampledNote")}
              </Typography>
            </CardContent>
          </Card>

          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>{t("downloadBreakdown")}</Typography>
              <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: "wrap" }}>
                <Metric label={t("downloads")} value={d.downloads} />
                <Metric label={t("downloadsCounted")} value={d.downloadsCounted} />
                <Metric label={t("botDownloads")} value={d.botDownloads} />
                <Metric label={t("botRequests")} value={d.botRequests} />
              </Stack>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
                {t("countedNote")}
              </Typography>
            </CardContent>
          </Card>

          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>{t("history")}</Typography>
              <UsageHistoryTable history={d.history} />
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>{t("settings")}</Typography>
              <UsageSettingsPanel initial={d.settings} />
            </CardContent>
          </Card>
        </Box>
  
      )}
    </AdminPageData>
  );
}

type Translate = ReturnType<typeof useTranslations<"Admin.usage">>;

/**
 * 最後の取得試行が何で落ちたかを出す。
 *
 * 取得は Cron の中で走るため、原文のメッセージまで見せないと
 * 権限不足なのか停止中なのかの切り分けができない。
 */
function MeasurementDiagnosis({ t, locale, status }: { t: Translate; locale: string; status: AnalyticsStatus | null }) {
  if (!status) return <Detail text={t("analyticsFailure.neverRun")} />;
  if (!status.failure) return <Detail text={t("analyticsFailure.lastOkButEmpty")} />;

  const { kind, status: httpStatus, detail } = status.failure;
  const at = new Date(status.at).toLocaleString(locale);
  const reason = t(`analyticsFailure.${kind}`);
  const head = httpStatus ? `${reason} (HTTP ${httpStatus})` : reason;

  return (
    <>
      <Detail text={t("analyticsFailure.lastAttempt", { at, reason: head })} />
      {detail && (
        <Typography
          variant="caption"
          component="pre"
          sx={{ mt: 0.5, whiteSpace: "pre-wrap", wordBreak: "break-word", opacity: 0.85 }}
        >
          {detail}
        </Typography>
      )}
    </>
  );
}

function Detail({ text }: { text: string }) {
  return <Typography variant="body2" sx={{ mt: 1 }}>{text}</Typography>;
}

/** null は未取得。0 と同じ見た目にすると「消費なし」と誤読されるため区別する */
function Metric({ label, value }: { label: string; value: number | null }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography variant="h5" sx={{ fontWeight: 700 }}>
        {value === null ? "-" : value.toLocaleString()}
      </Typography>
    </Box>
  );
}
