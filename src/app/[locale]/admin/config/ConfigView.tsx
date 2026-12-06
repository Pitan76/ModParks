"use client";

import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import { useTranslations } from "next-intl";
import AdminPageData from "@/components/admin/pages/AdminPageData";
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

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function ConfigView() {
  const tAdmin = useTranslations("Admin.config");
  return (
    <Box>
      <Typography variant="h4" sx={{ mb: 4, fontWeight: "bold" }}>{tAdmin("title")}</Typography>
      <AdminPageData page="config">
        {(d) => (
          <ConfigTabs
            appSettings={<AppSettingsPanel initialSettings={d.appSettings} />}
            workerVars={<WorkerVarsPanel initialVars={d.vars} loadError={d.varsError ?? undefined} />}
            secrets={
              <>
                <SecretsPanel initialSecrets={d.secrets} loadError={d.secretsError ?? undefined} />
                <SecretCopyPanel />
                {d.secretRevealEnabled && <SecretRevealPanel />}
              </>
            }
            taxonomy={<ConfigClient initialTags={d.tags} initialPlatforms={d.platforms} />}
            ddos={<DdosPanel initialState={d.ddosState} initialSettings={d.appSettings} />}
            reward={<AppSettingsGroupPanel initialSettings={d.appSettings} group="reward" titleKey="rewardSettingsTitle" descKey="rewardSettingsDesc" />}
            translation={<AppSettingsGroupPanel initialSettings={d.appSettings} group="translation" titleKey="translationSettingsTitle" descKey="translationSettingsDesc" />}
          />
        )}
      </AdminPageData>
    </Box>
  );
}
