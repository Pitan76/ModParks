import type { RuntimeConfig } from "@modparks/core/runtime/features";
import { sendAppAction } from "@/lib/http/appApi";

/**
 * 管理画面の運用モード・機能スイッチ・スナップショット生成のブラウザ側。
 * 以前の Server Action と同じ名前・引数・戻り値。失敗は { error } で返る。
 */
export const setFeatureEnabled = (feature: string, enabled: boolean, reason: string) =>
  sendAppAction<{ success: true; config: RuntimeConfig } | { error: string }>("/api/app/admin/runtime/features", "POST", { feature, enabled, reason });

export const setRuntimeMode = (mode: string, reason: string, durationHours: number) =>
  sendAppAction<{ success: true } | { error: string }>("/api/app/admin/runtime/mode", "POST", { mode, reason, durationHours });

export const generateSnapshotNow = () =>
  sendAppAction<{ success: true; detail: unknown } | { error: string }>("/api/app/admin/runtime/snapshot", "POST");
