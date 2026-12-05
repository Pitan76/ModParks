import type * as settings from "@modparks/core/settings/userSettings";
import type * as credentials from "@modparks/core/settings/credentials";
import type { updateProfileForm } from "@modparks/core/profile/edit";
import type { FollowListType, listFollows } from "@modparks/core/profile/follows";
import { getAppJson, sendAppAction } from "@/lib/http/appApi";

/**
 * 設定画面とプロフィール編集のブラウザ側。modparks-api の /api/app/* を呼ぶ。
 *
 * 以前の Server Action（lib/actions/settings.ts・profile.ts）と同じ名前・引数・戻り値にしてあり、
 * 画面側は import 先を変えるだけで済む。Server Action の暗黙の再取得に頼っていた画面は、
 * 自分で router.refresh() すること。
 */
type Result<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;

const id = (value: string) => encodeURIComponent(value);

export const updateProfile = (data: settings.ProfileFields) =>
  sendAppAction<Result<typeof settings.updateProfile>>("/api/app/settings/profile", "PATCH", data);

export const updateLocale = (locale: "ja" | "en") =>
  sendAppAction<Result<typeof settings.updateLocale>>("/api/app/settings/locale", "PATCH", { locale });

export const updateAvatar = (avatarUrl: string) =>
  sendAppAction<Result<typeof settings.updateAvatar>>("/api/app/settings/avatar", "PATCH", { avatarUrl });

export const toggleGithubVisibility = (show: boolean) =>
  sendAppAction<Result<typeof settings.toggleGithubVisibility>>("/api/app/settings/github-visibility", "PATCH", { show });

export const updatePostingSettings = (
  projectStatus: settings.PostingSettings["projectStatus"],
  ideaStatus: settings.PostingSettings["ideaStatus"],
  projectBodyFormat: settings.PostingSettings["projectBodyFormat"],
  ideaBodyFormat: settings.PostingSettings["ideaBodyFormat"],
  commentBodyFormat: settings.PostingSettings["commentBodyFormat"],
  license: string,
  commentsEnabled: boolean,
  recipesEnabled: boolean,
) => sendAppAction<Result<typeof settings.updatePostingSettings>>("/api/app/settings/posting", "PATCH", {
  projectStatus, ideaStatus, projectBodyFormat, ideaBodyFormat, commentBodyFormat, license, commentsEnabled, recipesEnabled,
});

export const updateIntegrations = (modrinthKey: string, curseforgeUploadApiToken?: string) =>
  sendAppAction<Result<typeof settings.updateIntegrations>>("/api/app/settings/integrations", "PATCH", { modrinthKey, curseforgeUploadApiToken });

export const completeOnboarding = () =>
  sendAppAction<Result<typeof settings.completeOnboarding>>("/api/app/settings/onboarding-complete", "POST");

export const generateApiKey = (name: string) =>
  sendAppAction<Result<typeof credentials.generateApiKey>>("/api/app/api-keys", "POST", { name });

export const deleteApiKey = (keyId: string) =>
  sendAppAction<Result<typeof credentials.deleteApiKey>>(`/api/app/api-keys/${id(keyId)}`, "DELETE");

const disconnect = (provider: credentials.OAuthProvider) =>
  sendAppAction<Result<typeof credentials.disconnectOAuthProvider>>(`/api/app/oauth-accounts/${provider}`, "DELETE");

export const disconnectGitHub = () => disconnect("github");

export const disconnectGoogle = () => disconnect("google");

/** プロフィール編集フォーム（/profile） */
export const updateProfileFromForm = (formData: FormData) =>
  sendAppAction<Result<typeof updateProfileForm>>("/api/app/profile", "PATCH", formData);

/** 対象ユーザーが居なければ例外（Server Action のときと同じ） */
export const getFollowList = (username: string, type: FollowListType) =>
  getAppJson<NonNullable<Result<typeof listFollows>>>(`/api/app/users/${id(username)}/follows?type=${type}`);
