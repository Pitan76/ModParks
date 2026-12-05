"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { getAuthWorker } from "@/lib/services/auth";
import { chreeIdConfig } from "@/lib/chreeid/client";
import { getAppSettings } from "@/lib/config/readSettings";
import { checkRateLimit } from "@/lib/rate-limit";
import * as account from "@modparks/core/settings/account";
import * as twoFactor from "@modparks/core/settings/twoFactor";
import type { SecurityDeps } from "@modparks/core/settings/securityContext";

/**
 * 本人確認を伴う設定の Server Action。本体は core/settings/account.ts・twoFactor.ts にあり、
 * 画面は modparks-api の /api/app/security/* から同じ本体を呼んでいる。
 * ここは互換のために残している薄いラッパで、認証とキャッシュの無効化だけを担う。
 */

async function securityDeps(): Promise<{ deps: SecurityDeps; userId: string }> {
  const { db, userId } = await getAuthenticatedDb();

  return { deps: { db, auth: await getAuthWorker(), chreeId: chreeIdConfig() }, userId };
}

/** 成功したときだけ設定画面を取り直させる */
function revalidateOnSuccess<T extends object>(result: T): T {
  if ("success" in result && result.success) revalidatePath("/settings");

  return result;
}

export const changeUsername = async (newId: string) => {
  const { db, userId } = await getAuthenticatedDb();

  return revalidateOnSuccess(await account.changeUsername(db, userId, newId));
};

export const changeEmail = async (newEmail: string, password?: string) => {
  const { deps, userId } = await securityDeps();
  const { blockedEmailDomains } = await getAppSettings();

  return revalidateOnSuccess(await account.changeEmail(deps, userId, newEmail, password, blockedEmailDomains));
};

export const changePassword = async (oldPass: string, newPass: string, totpToken?: string) => {
  const { deps, userId } = await securityDeps();

  return revalidateOnSuccess(await twoFactor.changePassword(deps, userId, oldPass, newPass, totpToken));
};

export const deleteAccount = async (passwordOrToken?: string) => {
  const { deps, userId } = await securityDeps();

  return account.deleteAccount(deps, userId, passwordOrToken);
};

export const deactivateAccount = async (passwordOrToken?: string) => {
  const { deps, userId } = await securityDeps();

  return account.deactivateAccount(deps, userId, passwordOrToken);
};

export const generateTotpSecret = async () => {
  const { deps, userId } = await securityDeps();

  return twoFactor.generateTotpSecret(deps, userId);
};

export const verifyAndEnableTotp = async (token: string) => {
  const { deps, userId } = await securityDeps();
  const allowAttempt = async () => (await checkRateLimit("2fa_verify", 10, 5 * 60 * 1000)).success;

  return revalidateOnSuccess(await twoFactor.verifyAndEnableTotp(deps, userId, token, allowAttempt));
};

export const disableTotp = async (passwordOrToken: string) => {
  const { deps, userId } = await securityDeps();

  return revalidateOnSuccess(await twoFactor.disableTotp(deps, userId, passwordOrToken));
};
