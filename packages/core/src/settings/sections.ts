import type { Database } from "@modparks/core/db/client";
import { readAppSettings } from "@modparks/core/config/readSettings";
import { getSettingsApiKeys, getSettingsCredentials, getSettingsPreferences, getSettingsUser } from "@modparks/core/settings/data";
import { getConnectedOAuthApps, getOwnedOAuthApps } from "@modparks/core/settings/oauthApps";
import { listGithubAppAccounts } from "@modparks/core/settings/githubAccounts";
import { getPointBalance, listPointTransactions } from "@modparks/core/rewards/points";
import { getCreatorRewardOptIn } from "@modparks/core/settings/creatorReward";

/**
 * 設定画面の各セクションが表示に使うデータ。以前はページ（サーバーコンポーネント）が描画時に読んでいた。
 * ページを静的に書き出すため、ブラウザから /api/app/settings/sections/:section で取りに来る。
 */
export type SectionContext = {
  db: Database;
  userId: string;
  settingsKv: KVNamespace;
  /** ChreeID の issuer。未設定なら null（連携しない） */
  chreeIdUrl: string | null;
  /** 未設定なら null */
  githubAppSlug: string | undefined;
};

const installUrl = (slug: string | undefined) => (slug ? `https://github.com/apps/${slug}/installations/new` : null);

async function integration({ db, userId, chreeIdUrl, githubAppSlug }: SectionContext) {
  const [user, prefs, githubAppAccounts] = await Promise.all([getSettingsUser(db, userId), getSettingsPreferences(db, userId), listGithubAppAccounts(db, userId)]);
  return { user, prefs, githubAppAccounts, chreeIdUrl, githubAppInstallUrl: installUrl(githubAppSlug) };
}

async function rewards({ db, userId, settingsKv }: SectionContext) {
  const [settings, balance, transactions, optIn] = await Promise.all([
    readAppSettings(settingsKv), getPointBalance(db, userId), listPointTransactions(db, userId), getCreatorRewardOptIn(db, userId),
  ]);
  return { creatorRewardEnabled: settings.creatorRewardEnabled, balance, transactions, optIn };
}

export const SETTINGS_SECTIONS = {
  profile: ({ db, userId }: SectionContext) => getSettingsUser(db, userId),
  notifications: ({ db, userId }: SectionContext) => getSettingsPreferences(db, userId),
  posting: ({ db, userId }: SectionContext) => getSettingsPreferences(db, userId),
  security: ({ db, userId }: SectionContext) => getSettingsCredentials(db, userId),
  account: async ({ db, userId }: SectionContext) => {
    const [user, credentials] = await Promise.all([getSettingsUser(db, userId), getSettingsCredentials(db, userId)]);
    return { user, credentials };
  },
  developer: async ({ db, userId }: SectionContext) => {
    const [apiKeys, ownedApps, connectedApps] = await Promise.all([getSettingsApiKeys(db, userId), getOwnedOAuthApps(db, userId), getConnectedOAuthApps(db, userId)]);
    return { apiKeys, ownedApps, connectedApps };
  },
  integration,
  rewards,
};

export type SettingsSectionName = keyof typeof SETTINGS_SECTIONS;
export type SettingsSectionData<S extends SettingsSectionName> = Awaited<ReturnType<(typeof SETTINGS_SECTIONS)[S]>>;

export const isSettingsSection = (s: string): s is SettingsSectionName => Object.hasOwn(SETTINGS_SECTIONS, s);
