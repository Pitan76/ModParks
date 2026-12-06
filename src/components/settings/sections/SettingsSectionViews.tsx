"use client";

import { useLocationSearch } from "@/lib/hooks/useLocationSearch";
import { useTranslations } from "next-intl";
import SectionData from "./SectionData";
import {
  AccountSectionLazy, DeveloperTabsLazy, IntegrationTabLazy, NotificationsTabLazy,
  PostingTabLazy, ProfileTabLazy, SecuritySectionLazy,
} from "@/components/settings/SectionsLazy";

/**
 * 設定の各セクションの中身。props の組み立ては以前のページ（サーバーコンポーネント）と同じ。
 */
export function ProfileSettingsView() {
  const t = useTranslations("Settings");
  return (
    <SectionData section="profile" title={t("profile.title")}>
      {(user) => <ProfileTabLazy user={user} showGithubLink={user.showGithubLink && !!user.githubUsername} githubUsername={user.githubUsername} />}
    </SectionData>
  );
}

export function NotificationsSettingsView() {
  const t = useTranslations("Settings");
  return (
    <SectionData section="notifications" title={t("notifications.title")}>
      {(prefs) => <NotificationsTabLazy initialPrefs={prefs.notificationPrefs} initialWebhookUrl={prefs.discordWebhookUrl} />}
    </SectionData>
  );
}

export function PostingSettingsView() {
  const t = useTranslations("Settings");
  return (
    <SectionData section="posting" title={t("posting.title")}>
      {(p) => (
        <PostingTabLazy
          defaultProjectStatus={p.defaultProjectStatus} defaultIdeaStatus={p.defaultIdeaStatus}
          defaultProjectBodyFormat={p.defaultProjectBodyFormat} defaultIdeaBodyFormat={p.defaultIdeaBodyFormat}
          defaultCommentBodyFormat={p.defaultCommentBodyFormat} defaultLicense={p.defaultLicense}
          defaultCommentsEnabled={p.defaultCommentsEnabled} defaultRecipesEnabled={p.defaultRecipesEnabled}
        />
      )}
    </SectionData>
  );
}

export function SecuritySettingsView() {
  const t = useTranslations("Settings");
  return (
    <SectionData section="security" title={t("security.title")}>
      {(c) => <SecuritySectionLazy twoFactorEnabled={c.twoFactorEnabled} passkeys={c.passkeys} />}
    </SectionData>
  );
}

/** ?error= は他の画面から戻されたときの理由。既知のものだけ文言に置き換える */
export function AccountSettingsView() {
  const t = useTranslations("Settings");
  const rawError = useLocationSearch().get("error") ?? undefined;
  const error = rawError === "admin_password_required" ? t("errors.adminPasswordRequired") : rawError;
  return (
    <SectionData section="account" title={t("account.title")}>
      {({ user, credentials }) => (
        <AccountSectionLazy user={user} hasPassword={credentials.hasPassword} twoFactorEnabled={credentials.twoFactorEnabled} error={error} />
      )}
    </SectionData>
  );
}

export function DeveloperSettingsView() {
  const t = useTranslations("Settings");
  return (
    <SectionData section="developer" title={t("developer.title")}>
      {(d) => <DeveloperTabsLazy apiKeys={d.apiKeys} ownedApps={d.ownedApps} connectedApps={d.connectedApps} />}
    </SectionData>
  );
}

export function IntegrationSettingsView() {
  const t = useTranslations("Settings");
  return (
    <SectionData section="integration" title={t("integration.title")}>
      {({ user, prefs, githubAppAccounts, chreeIdUrl, githubAppInstallUrl }) => (
        <IntegrationTabLazy
          modrinthApiKey={prefs.modrinthApiKey} curseforgeProjectId={prefs.curseforgeProjectId}
          curseforgeVerified={prefs.curseforgeVerified} curseforgeVerifyCode={prefs.curseforgeVerifyCode}
          curseforgeUploadApiToken={prefs.curseforgeUploadApiToken} isGitHubConnected={prefs.isGitHubConnected}
          isGoogleConnected={prefs.isGoogleConnected} chreeIdUrl={chreeIdUrl} isChreeIdConnected={prefs.isChreeIdConnected}
          showGithubLinkInitial={user.showGithubLink} githubAppAccounts={githubAppAccounts} githubAppInstallUrl={githubAppInstallUrl}
        />
      )}
    </SectionData>
  );
}
