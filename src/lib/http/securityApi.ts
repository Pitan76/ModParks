import type { RegistrationResponseJSON } from "@simplewebauthn/types";
import type * as account from "@modparks/core/settings/account";
import type * as twoFactor from "@modparks/core/settings/twoFactor";
import type * as passkeys from "@modparks/core/settings/passkeys";
import { getAppJson, sendAppAction } from "@/lib/http/appApi";

/**
 * 本人確認を伴う設定とパスキーのブラウザ側。modparks-api の /api/app/security/*・/api/app/passkeys/* を呼ぶ。
 *
 * 以前の Server Action（lib/actions/settingsSecurity.ts・passkey.ts）と同じ名前・引数・戻り値にしてあり、
 * 画面側は import 先を変えるだけで済む。
 */
type Result<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;

export type { PasskeyInfo } from "@modparks/core/settings/passkeys";

export const changeUsername = (username: string) =>
  sendAppAction<Result<typeof account.changeUsername>>("/api/app/security/username", "PATCH", { username });

export const changeEmail = (email: string, password?: string) =>
  sendAppAction<Result<typeof account.changeEmail>>("/api/app/security/email", "PATCH", { email, password });

export const changePassword = (oldPassword: string, newPassword: string, totpToken?: string) =>
  sendAppAction<Result<typeof twoFactor.changePassword>>("/api/app/security/password", "PATCH", { oldPassword, newPassword, totpToken });

export const deleteAccount = (passwordOrToken?: string) =>
  sendAppAction<Result<typeof account.deleteAccount>>("/api/app/security/delete-account", "POST", { passwordOrToken });

export const deactivateAccount = (passwordOrToken?: string) =>
  sendAppAction<Result<typeof account.deactivateAccount>>("/api/app/security/deactivate", "POST", { passwordOrToken });

export const generateTotpSecret = () =>
  sendAppAction<Result<typeof twoFactor.generateTotpSecret>>("/api/app/security/totp", "POST");

export const verifyAndEnableTotp = (token: string) =>
  sendAppAction<Result<typeof twoFactor.verifyAndEnableTotp>>("/api/app/security/totp/enable", "POST", { token });

export const disableTotp = (passwordOrToken: string) =>
  sendAppAction<Result<typeof twoFactor.disableTotp>>("/api/app/security/totp/disable", "POST", { passwordOrToken });

export const listPasskeys = () => getAppJson<passkeys.PasskeyInfo[]>("/api/app/passkeys");

export const startPasskeyRegistration = () =>
  sendAppAction<Result<typeof passkeys.startPasskeyRegistration>>("/api/app/passkeys/registration-options", "POST");

export const finishPasskeyRegistration = (response: RegistrationResponseJSON, name: string) =>
  sendAppAction<Result<typeof passkeys.finishPasskeyRegistration>>("/api/app/passkeys", "POST", { response, name });

export const renamePasskey = (credentialID: string, name: string) =>
  sendAppAction<Result<typeof passkeys.renamePasskey>>(`/api/app/passkeys/${encodeURIComponent(credentialID)}`, "PATCH", { name });

export const deletePasskey = (credentialID: string) =>
  sendAppAction<Result<typeof passkeys.deletePasskey>>(`/api/app/passkeys/${encodeURIComponent(credentialID)}`, "DELETE");
