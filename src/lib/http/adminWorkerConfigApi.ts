import type * as secrets from "@modparks/core/admin/workerSecrets";
import type * as vars from "@modparks/core/admin/workerVars";
import { sendAppAction } from "@/lib/http/appApi";

/**
 * 管理画面の Worker シークレット・vars のブラウザ側。modparks-api の /api/app/admin/{secrets,vars} を呼ぶ。
 * 以前の Server Action（lib/actions/workerSecrets.ts など）と同じ名前・戻り値にしてある。
 */
type Result<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;

export type { SecretEntry } from "@modparks/core/admin/workerSecrets";
export type { WorkerVar } from "@modparks/core/admin/workerVars";

export const setSecret = (name: string, value: string, totpToken: string) =>
  sendAppAction<Result<typeof secrets.setSecret>>("/api/app/admin/secrets", "POST", { name, value, totpToken });

export const removeSecret = (name: string, totpToken: string) =>
  sendAppAction<Result<typeof secrets.removeSecret>>(`/api/app/admin/secrets/${encodeURIComponent(name)}`, "DELETE", { totpToken });

export const revealSecret = (name: string, totpToken: string) =>
  sendAppAction<Result<typeof secrets.revealSecret>>(`/api/app/admin/secrets/${encodeURIComponent(name)}/reveal`, "POST", { totpToken });

export const proposeWorkerVarsChange = (changes: Record<string, string>) =>
  sendAppAction<Result<typeof vars.proposeWorkerVarsChange>>("/api/app/admin/vars", "POST", { changes });
