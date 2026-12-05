import { and, eq } from "drizzle-orm";
import type { RegistrationResponseJSON, AuthenticatorTransportFuture } from "@simplewebauthn/types";
import type { Database } from "@modparks/core/db/client";
import { authenticators, users, userProfiles } from "@modparks/core/db/schema";
import { generateRegistrationOptions, verifyRegistration } from "@modparks/core/auth/authWorker";

/**
 * パスキーの登録・一覧・名前変更・削除。暗号処理は認証サイドカー（modparks-auth）で行う。
 * Next の Server Action と modparks-api の両方から呼ぶ。戻り値は移設前の Server Action と同じ形。
 */

export interface PasskeyInfo {
  credentialID: string;
  name: string | null;
  createdAt: Date | null;
}

/** RP ID と期待する origin。環境ごとにドメインが変わるため、要求のホストから決める */
export type RpContext = { rpId: string; origin: string; rpName: string };

/** 登録の 2 往復の間だけ challenge を預かる場所。セッションが JWT なので Cookie を使う */
export type ChallengeStore = {
  get: () => Promise<string | undefined>;
  set: (challenge: string) => Promise<void> | void;
  clear: () => Promise<void> | void;
};

export type PasskeyDeps = { db: Database; auth: Fetcher; rp: RpContext; challenge: ChallengeStore };

const RP_NAME = "ModParks";

/** 要求の URL から RP の情報を作る。開発環境（localhost）と本番の両方で同じ式が使える */
export function rpContextFromUrl(url: string): RpContext {
  const { hostname, origin } = new URL(url);

  return { rpId: hostname, origin, rpName: RP_NAME };
}

export async function listPasskeys(db: Database, userId: string): Promise<PasskeyInfo[]> {
  return db
    .select({ credentialID: authenticators.credentialID, name: authenticators.name, createdAt: authenticators.createdAt })
    .from(authenticators)
    .where(eq(authenticators.userId, userId));
}

/** 認証器に表示する名前。セッションではなく DB から取る（変更が即座に反映されるように） */
async function loadDisplayNames(db: Database, userId: string) {
  const row = await db.select({ email: users.email, username: userProfiles.username, displayName: userProfiles.displayName })
    .from(users).leftJoin(userProfiles, eq(userProfiles.userId, users.id)).where(eq(users.id, userId)).get();

  return { userName: row?.email || row?.username || userId, userDisplayName: row?.displayName || row?.username || userId };
}

/** 登録の 1 往復目。既存のパスキーは excludeCredentials に入れて二重登録を防ぐ */
export async function startPasskeyRegistration(deps: PasskeyDeps, userId: string) {
  const existing = await deps.db.select().from(authenticators).where(eq(authenticators.userId, userId));
  const options = await generateRegistrationOptions(deps.auth, {
    rpName: deps.rp.rpName,
    rpID: deps.rp.rpId,
    userID: userId,
    ...(await loadDisplayNames(deps.db, userId)),
    excludeCredentials: existing.map((a: typeof authenticators.$inferSelect) => ({
      id: a.credentialID,
      transports: a.transports ? (JSON.parse(a.transports) as AuthenticatorTransportFuture[]) : undefined,
    })),
  });

  await deps.challenge.set(options.challenge);
  return options;
}

/** 登録の 2 往復目。ブラウザの応答を検証して保存する */
export async function finishPasskeyRegistration(deps: PasskeyDeps, userId: string, response: RegistrationResponseJSON, name: string) {
  const expectedChallenge = await deps.challenge.get();
  if (!expectedChallenge) return { error: "CHALLENGE_EXPIRED" };

  const verification = await verifyRegistration(deps.auth, { response, expectedChallenge, expectedOrigin: deps.rp.origin, expectedRPID: deps.rp.rpId });
  // 成否にかかわらず使い捨てる。同じ challenge での再送を通さないため
  await deps.challenge.clear();
  if (!verification.verified || !verification.registrationInfo) return { error: "VERIFICATION_FAILED" };

  const info = verification.registrationInfo;
  await deps.db.insert(authenticators).values({
    credentialID: info.credentialID,
    userId,
    providerAccountId: userId,
    credentialPublicKey: info.credentialPublicKey,
    counter: info.counter,
    credentialDeviceType: info.credentialDeviceType,
    credentialBackedUp: info.credentialBackedUp,
    transports: response.response.transports ? JSON.stringify(response.response.transports) : null,
    name: name.trim() || null,
    createdAt: new Date(),
  });

  return { success: true };
}

export async function renamePasskey(db: Database, userId: string, credentialID: string, name: string) {
  await db.update(authenticators).set({ name: name.trim() || null })
    .where(and(eq(authenticators.userId, userId), eq(authenticators.credentialID, credentialID)));

  return { success: true };
}

export async function deletePasskey(db: Database, userId: string, credentialID: string) {
  await db.delete(authenticators).where(and(eq(authenticators.userId, userId), eq(authenticators.credentialID, credentialID)));

  return { success: true };
}
