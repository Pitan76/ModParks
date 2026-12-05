import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getAdminDb } from "@/lib/auth-helpers";
import { tags, platforms } from "@modparks/core/db/schema";
import { getAppSettings } from "@/lib/config/readSettings";
import { listWorkerVars } from "@modparks/core/admin/workerVars";
import { listSecrets, SECRET_REVEAL_ENABLED } from "@modparks/core/admin/workerSecrets";
import { cloudflareApiConfigFrom } from "@modparks/core/admin/cloudflareSecrets";
import { githubConfigRepoFrom } from "@modparks/core/admin/githubConfigRepo";
import { getDdosStateAction } from "@/lib/actions/admin";
import ConfigClient from "./ConfigClientLazy";
import ConfigTabs from "./ConfigTabs";
import AppSettingsPanel from "./AppSettingsPanel";
import AppSettingsGroupPanel from "./AppSettingsGroupPanel";
import WorkerVarsPanel from "./WorkerVarsPanel";
import SecretsPanel from "./SecretsPanel";
// 【一時的】VAPID 鍵の回収用。回収後は SECRET_REVEAL_ENABLED を false にする
import SecretRevealPanel from "./SecretRevealPanel";
// 【移行用】メイン Worker のシークレットを modparks-api へ写す。移行後に削除する
import SecretCopyPanel from "./SecretCopyPanel";
import DdosPanel from "./DdosPanel";

export default async function AdminConfigPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const tAdmin = await getTranslations("Admin.config");

  const { db } = await getAdminDb();

  const [allTags, allPlatforms, appSettings, varsResult, secretsResult, ddosStateVal] = await Promise.all([
    db.select().from(tags).all(),
    db.select().from(platforms).all(),
    getAppSettings(),
    listWorkerVars(githubConfigRepoFrom(process.env)),
    listSecrets(cloudflareApiConfigFrom(process.env)),
    getDdosStateAction(),
  ]);

  return (
    <Box>
      <Typography variant="h4" sx={{ mb: 4, fontWeight: "bold" }}>
        {tAdmin("title")}
      </Typography>
      <ConfigTabs
        appSettings={<AppSettingsPanel initialSettings={appSettings} />}
        workerVars={
          <WorkerVarsPanel
            initialVars={"success" in varsResult ? varsResult.vars : []}
            loadError={"error" in varsResult ? varsResult.error : undefined}
          />
        }
        secrets={
          <>
            <SecretsPanel
              initialSecrets={"success" in secretsResult ? secretsResult.secrets : []}
              loadError={"error" in secretsResult ? secretsResult.error : undefined}
            />
            <SecretCopyPanel />
            {SECRET_REVEAL_ENABLED && <SecretRevealPanel />}
          </>
        }
        taxonomy={<ConfigClient initialTags={allTags} initialPlatforms={allPlatforms} />}
        ddos={<DdosPanel initialState={ddosStateVal ?? {
          stateKey: "global",
          currentState: "NORMAL",
          attackDetectedAt: 0,
          underAttackEnabledAt: 0,
          scheduledDisableAt: 0,
          cooldownUntil: 0,
          protectionDuration: 600000,
          lastNormalAt: 0,
          updatedAt: 0,
        }} initialSettings={appSettings} />}
        reward={
          <AppSettingsGroupPanel
            initialSettings={appSettings}
            group="reward"
            titleKey="rewardSettingsTitle"
            descKey="rewardSettingsDesc"
          />
        }
        translation={
          <AppSettingsGroupPanel
            initialSettings={appSettings}
            group="translation"
            titleKey="translationSettingsTitle"
            descKey="translationSettingsDesc"
          />
        }
      />
    </Box>
  );
}
