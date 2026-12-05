import type { ConsentResult } from "@modparks/core/oauth/consent";
import { sendAppAction } from "@/lib/http/appApi";

/** 同意画面のブラウザ側。以前の Server Action（lib/actions/oauthConsent.ts）と同じ名前・引数・戻り値 */
export const approveAuthorization = (rawQuery: string) => sendAppAction<ConsentResult>("/api/app/oauth/consent/approve", "POST", { query: rawQuery });

export const denyAuthorization = (rawQuery: string) => sendAppAction<ConsentResult>("/api/app/oauth/consent/deny", "POST", { query: rawQuery });
