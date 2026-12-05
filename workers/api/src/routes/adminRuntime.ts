import type { Context, Hono } from "hono";
import { setFeatureEnabled, setRuntimeMode } from "@modparks/core/admin/runtime";
import { generateSnapshot } from "@modparks/core/snapshot/generate";
import type { ApiWorkerEnv } from "../env";
import { adminRoute, readBody } from "../adminRoute";

/** 管理画面の運用モード・機能スイッチ・スナップショット生成（/api/app/admin/runtime/*）。以前は Server Action だった */
const text = (value: unknown) => (typeof value === "string" ? value : "");

const postFeature = adminRoute(async (c, admin) => {
  const b = await readBody(c);
  return setFeatureEnabled(admin, c.env.SETTINGS_KV, text(b.feature), b.enabled === true, text(b.reason));
});

const postMode = adminRoute(async (c, admin) => {
  const b = await readBody(c);
  return setRuntimeMode(admin, c.env.SETTINGS_KV, text(b.mode), text(b.reason), typeof b.durationHours === "number" ? b.durationHours : 0);
});

/**
 * 通常は日次のバックアップ Cron に相乗りしているが、それだと内容の確認に丸一日かかる。
 * 静的ファイルは公開サイトから取る（Cron と同じ取り方）。
 */
const postSnapshot = adminRoute(async (c, admin) => {
  const origin = new URL(c.env.NEXT_PUBLIC_APP_URL).origin;
  try {
    const detail = await generateSnapshot({ db: admin.db, bucket: c.env.modparks_static, r2PublicUrl: c.env.R2_PUBLIC_URL, fetchAsset: (path) => fetch(`${origin}${path}`) });
    return { success: true, detail };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Snapshot generation failed" };
  }
});

export function registerAdminRuntimeApi(app: Hono<{ Bindings: ApiWorkerEnv }>) {
  app.post("/api/app/admin/runtime/features", postFeature);
  app.post("/api/app/admin/runtime/mode", postMode);
  app.post("/api/app/admin/runtime/snapshot", postSnapshot);

  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const path of ["features", "mode", "snapshot"]) app.all(`/api/app/admin/runtime/${path}`, methodNotAllowed);
}
