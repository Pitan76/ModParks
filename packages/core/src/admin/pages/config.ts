import { platforms, tags } from "@modparks/core/db/schema";
import { readAppSettings } from "@modparks/core/config/readSettings";
import { cloudflareApiConfigFrom } from "@modparks/core/admin/cloudflareSecrets";
import { githubConfigRepoFrom } from "@modparks/core/admin/githubConfigRepo";
import { getDdosStateRow } from "@modparks/core/admin/ddos";
import { listSecrets, SECRET_REVEAL_ENABLED } from "@modparks/core/admin/workerSecrets";
import { listWorkerVars } from "@modparks/core/admin/workerVars";
import type { AdminPageContext } from "./context";

/**
 * 設定ページの全タブの表示データ。vars とシークレットは外部 API から読むため、
 * 失敗しても他のタブは出せるよう error として返す。
 */
export async function configPage({ admin, settingsKv, env }: AdminPageContext) {
  const [allTags, allPlatforms, appSettings, varsResult, secretsResult, ddosState] = await Promise.all([
    admin.db.select().from(tags).all(),
    admin.db.select().from(platforms).all(),
    readAppSettings(settingsKv),
    listWorkerVars(githubConfigRepoFrom(env)),
    listSecrets(cloudflareApiConfigFrom(env)),
    getDdosStateRow(admin),
  ]);
  // getDdosStateRow は無ければ作ってから読むので、ここで欠けるのは DB の異常
  if (!ddosState) throw new Error("ddos_state row is missing after initialization");
  return {
    tags: allTags, platforms: allPlatforms, appSettings, ddosState, secretRevealEnabled: SECRET_REVEAL_ENABLED,
    vars: "success" in varsResult ? varsResult.vars : [], varsError: "error" in varsResult ? varsResult.error : null,
    secrets: "success" in secretsResult ? secretsResult.secrets : [], secretsError: "error" in secretsResult ? secretsResult.error : null,
  };
}
