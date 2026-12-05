import type * as oauthApps from "@modparks/core/oauth/apps";
import type { setCreatorRewardOptIn as coreSetCreatorRewardOptIn } from "@modparks/core/settings/creatorReward";
import type * as cfVerify from "@modparks/core/settings/curseforgeVerify";
import type { ClaimResult } from "@modparks/core/chreeid/claim";
import { sendAppAction } from "@/lib/http/appApi";

/**
 * アカウントまわりの個別機能のブラウザ側。modparks-api の /api/app/* を呼ぶ。
 *
 * 以前の Server Action（lib/actions/trustedDevices.ts・oauthApps.ts・creatorReward.ts・cf-verify.ts・
 * chreeId.ts・scanAppeal.ts の createScanAppeal）と同じ名前・引数・戻り値にしてあり、
 * 画面側は import 先を変えるだけで済む。
 */
type Result<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;
type Success = { success: boolean };

const id = (value: string) => encodeURIComponent(value);

export type { OAuthAppInput } from "@modparks/core/oauth/apps";

export const rememberCurrentBrowser = () => sendAppAction<Success>("/api/app/trusted-devices/current", "POST");

export const revokeTrustedDevice = (deviceId: string) => sendAppAction<Success>(`/api/app/trusted-devices/${id(deviceId)}`, "DELETE");

export const revokeAllTrustedDevices = () => sendAppAction<Success>("/api/app/trusted-devices", "DELETE");

export const createOAuthApp = (input: oauthApps.OAuthAppInput) =>
  sendAppAction<Result<typeof oauthApps.createOAuthApp>>("/api/app/oauth-apps", "POST", input);

export const updateOAuthApp = (clientId: string, input: oauthApps.OAuthAppInput) =>
  sendAppAction<Result<typeof oauthApps.updateOAuthApp>>(`/api/app/oauth-apps/${id(clientId)}`, "PATCH", input);

export const regenerateOAuthAppSecret = (clientId: string) =>
  sendAppAction<Result<typeof oauthApps.regenerateOAuthAppSecret>>(`/api/app/oauth-apps/${id(clientId)}/secret`, "POST");

export const deleteOAuthApp = (clientId: string) =>
  sendAppAction<Result<typeof oauthApps.deleteOAuthApp>>(`/api/app/oauth-apps/${id(clientId)}`, "DELETE");

export const revokeOAuthConnection = (clientId: string) =>
  sendAppAction<Result<typeof oauthApps.revokeOAuthConnection>>(`/api/app/oauth-connections/${id(clientId)}`, "DELETE");

/** 未ログインは例外になる（Server Action の頃の { error: "unauthorized" } は返らない） */
export const setCreatorRewardOptIn = (optIn: boolean) =>
  sendAppAction<Result<typeof coreSetCreatorRewardOptIn> | { error: string }>("/api/app/settings/creator-reward", "PATCH", { optIn });

export const startCfVerification = (projectId: string) =>
  sendAppAction<Result<typeof cfVerify.startCfVerification>>("/api/app/curseforge-verification", "POST", { projectId });

export const confirmCfVerification = () =>
  sendAppAction<cfVerify.CfVerifyResult>("/api/app/curseforge-verification/confirm", "POST");

export const startChreeIdClaim = () => sendAppAction<ClaimResult>("/api/app/chreeid/claim", "POST");

export const createScanAppeal = (versionId: string, formData: FormData) =>
  sendAppAction<{ success: true } | { error: string }>(`/api/app/versions/${id(versionId)}/scan-appeal`, "POST", formData);
