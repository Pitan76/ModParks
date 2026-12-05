"use server";

import type { RegistrationResponseJSON } from "@simplewebauthn/types";
import { revalidatePath } from "next/cache";
import { getAuthWorker } from "@/lib/services/auth";
import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { getRpContext } from "@/lib/webauthn/config";
import { setChallenge, getChallenge, clearChallenge } from "@/lib/webauthn/challenge";
import * as core from "@modparks/core/settings/passkeys";

/**
 * パスキーの Server Action。本体は core/settings/passkeys.ts にあり、
 * 画面は modparks-api の /api/app/passkeys/* から同じ本体を呼んでいる。
 * ここは互換のために残している薄いラッパで、認証とキャッシュの無効化だけを担う。
 */
export type { PasskeyInfo } from "@modparks/core/settings/passkeys";

async function passkeyDeps(): Promise<{ deps: core.PasskeyDeps; userId: string }> {
  const { db, userId } = await getAuthenticatedDb();
  const challenge: core.ChallengeStore = {
    get: () => getChallenge("reg"),
    set: (value) => setChallenge("reg", value),
    clear: () => clearChallenge("reg"),
  };

  return { deps: { db, auth: await getAuthWorker(), rp: await getRpContext(), challenge }, userId };
}

export const listPasskeys = async () => {
  const { db, userId } = await getAuthenticatedDb();

  return core.listPasskeys(db, userId);
};

export const startPasskeyRegistration = async () => {
  const { deps, userId } = await passkeyDeps();

  return core.startPasskeyRegistration(deps, userId);
};

export const finishPasskeyRegistration = async (response: RegistrationResponseJSON, name: string) => {
  const { deps, userId } = await passkeyDeps();
  const result = await core.finishPasskeyRegistration(deps, userId, response, name);
  if ("success" in result) revalidatePath("/settings");

  return result;
};

export const renamePasskey = async (credentialID: string, name: string) => {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.renamePasskey(db, userId, credentialID, name);
  revalidatePath("/settings");

  return result;
};

export const deletePasskey = async (credentialID: string) => {
  const { db, userId } = await getAuthenticatedDb();
  const result = await core.deletePasskey(db, userId, credentialID);
  revalidatePath("/settings");

  return result;
};
