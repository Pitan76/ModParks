import { eq } from "drizzle-orm";
import { settingsAudit, users } from "@modparks/core/db/schema";
import { readRuntimeConfig, writeRuntimeConfig } from "@modparks/core/runtime/config";
import { RUNTIME_FEATURES, RUNTIME_MODES, type RuntimeConfig, type RuntimeFeature, type RuntimeMode } from "@modparks/core/runtime/features";
import { applyModeChange } from "@modparks/core/runtime/mode";
import type { AdminContext } from "@modparks/core/admin/context";

/** 管理画面の運用モードと機能スイッチ。戻り値は移設前の Server Action と同じ */

const isKnownFeature = (value: string): value is RuntimeFeature => (RUNTIME_FEATURES as readonly string[]).includes(value);
const isKnownMode = (value: string): value is RuntimeMode => (RUNTIME_MODES as readonly string[]).includes(value);

async function auditRuntime({ db, adminId }: AdminContext, key: string, before: unknown, after: unknown) {
  const actor = await db.select({ email: users.email }).from(users).where(eq(users.id, adminId)).get();
  await db.insert(settingsAudit).values({
    scope: "app" as const,
    key,
    oldValue: JSON.stringify(before),
    newValue: JSON.stringify(after),
    changedBy: adminId,
    changedByEmail: actor?.email ?? undefined,
  });
}

/**
 * 機能スイッチを切り替える。
 * 停止時は理由を必須にする。理由の無い停止は、後から見て「戻してよいのか」が判断できなくなるため。
 */
export async function setFeatureEnabled(admin: AdminContext, kv: KVNamespace, feature: string, enabled: boolean, reason: string): Promise<{ success: true; config: RuntimeConfig } | { error: string }> {
  if (!isKnownFeature(feature)) return { error: "Unknown feature" };
  if (!enabled && !reason.trim()) return { error: "Reason is required to disable a feature" };

  const current = await readRuntimeConfig(kv);
  const state = enabled ? { enabled: true as const } : { enabled: false as const, reason: reason.trim(), disabledAt: Date.now() };
  const next: RuntimeConfig = { ...current, features: { ...current.features, [feature]: state } };

  await writeRuntimeConfig(kv, next);
  await auditRuntime(admin, `runtime.${feature}`, current.features[feature] ?? { enabled: true }, next.features[feature]);
  return { success: true, config: next };
}

/**
 * 運用モードを切り替える。
 * NORMAL 以外にするときは理由と期限を必須にする。無期限で止められると、戻し忘れたまま気づかれない事故が起きる。
 */
export async function setRuntimeMode(admin: AdminContext, kv: KVNamespace, mode: string, reason: string, durationHours: number): Promise<{ success: true } | { error: string }> {
  if (!isKnownMode(mode)) return { error: "Unknown mode" };

  const before = (await readRuntimeConfig(kv)).mode ?? { mode: "NORMAL" as RuntimeMode };
  try {
    await applyModeChange(kv, { mode, reason, durationHours });
  } catch (e) {
    // 期限・理由の不足は applyModeChange が例外で伝える。画面には文言として返す
    return { error: e instanceof Error ? e.message : "Failed to change mode" };
  }

  await auditRuntime(admin, "runtime.mode", before, (await readRuntimeConfig(kv)).mode);
  return { success: true };
}
