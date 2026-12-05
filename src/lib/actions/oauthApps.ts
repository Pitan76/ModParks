"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import * as core from "@modparks/core/oauth/apps";

/**
 * OAuth アプリの Server Action。本体は core/oauth/apps.ts にあり、
 * 画面は modparks-api の /api/app/oauth-apps/* から同じ本体を呼んでいる。
 * ここは互換のために残している薄いラッパで、認証とキャッシュの無効化だけを担う。
 */
export type { OAuthAppInput } from "@modparks/core/oauth/apps";

const SETTINGS_PATH = "/settings/developer";

async function run<T>(fn: (db: Awaited<ReturnType<typeof getAuthenticatedDb>>["db"], userId: string) => Promise<T>): Promise<T> {
  const { db, userId } = await getAuthenticatedDb();
  const result = await fn(db, userId);
  revalidatePath(SETTINGS_PATH);

  return result;
}

export const createOAuthApp = async (input: core.OAuthAppInput) => run((db, userId) => core.createOAuthApp(db, userId, input));

export const updateOAuthApp = async (clientId: string, input: core.OAuthAppInput) => run((db, userId) => core.updateOAuthApp(db, userId, clientId, input));

export const regenerateOAuthAppSecret = async (clientId: string) => run((db, userId) => core.regenerateOAuthAppSecret(db, userId, clientId));

export const deleteOAuthApp = async (clientId: string) => run((db, userId) => core.deleteOAuthApp(db, userId, clientId));

export const revokeOAuthConnection = async (clientId: string) => run((db, userId) => core.revokeOAuthConnection(db, userId, clientId));
