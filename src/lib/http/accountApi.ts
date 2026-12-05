import { sendAppAction } from "@/lib/http/appApi";

/**
 * 新規登録・パスワード再設定のブラウザ側。modparks-api の /api/app/account/* を呼ぶ。
 * 以前の Server Action（lib/actions/auth.ts）と同じ名前・引数・戻り値にしてある。
 */
type Result = { success?: true; error?: string };

export const sendRegistrationEmail = (formData: FormData) => sendAppAction<Result>("/api/app/account/register/email", "POST", formData);
export const registerUser = (formData: FormData) => sendAppAction<Result>("/api/app/account/register", "POST", formData);
export const requestPasswordReset = (formData: FormData) => sendAppAction<Result>("/api/app/account/password-reset/request", "POST", formData);
export const resetPasswordWithToken = (formData: FormData) => sendAppAction<Result>("/api/app/account/password-reset", "POST", formData);
