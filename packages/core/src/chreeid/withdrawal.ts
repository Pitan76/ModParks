import { and, eq } from "drizzle-orm";
import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload } from "jose";
import type { Database } from "@modparks/core/db/client";
import { accounts, users } from "@modparks/core/db/schema";
import type { ChreeIdConfig } from "@modparks/core/chreeid/client";
import { CHREEID_PROVIDER } from "@modparks/core/chreeid/provision";
import { softDeleteUser } from "@modparks/core/settings/account";

/**
 * ChreeID の退会に伴う削除依頼（クライアント設定「削除依頼の URL」）への応答。
 * 取り決めは ChreeID 側の docs/INTEGRATION.md「退会時の削除依頼を受け取る」。
 */

const EVENT = "urn:chreeid:event:account-withdrawn";

/** 時計のずれとして許す秒数 */
const CLOCK_TOLERANCE_SEC = 60;

const JWKS_UNAVAILABLE = new Set(["ERR_JWKS_TIMEOUT", "ERR_JWKS_INVALID"]);

export type WithdrawalAction = "check" | "delete";

export type WithdrawalClaims = { action: WithdrawalAction; sub: string | null; serviceUserId: string | null };

/** ChreeID へ返す JSON */
export type WithdrawalAnswer = { accepted: boolean; reason?: string; grace_days?: number };

const nonEmpty = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

function readClaims(payload: JWTPayload): WithdrawalClaims | null {
  const events = payload.events as Record<string, { action?: unknown }> | undefined;
  const action = events?.[EVENT]?.action;
  if (action !== "check" && action !== "delete") return null;

  return { action, sub: nonEmpty(payload.sub), serviceUserId: nonEmpty(payload.service_user_id) };
}

/**
 * withdrawal_token の署名とクレームを確かめる。サーバ間で直接届くため署名は省けない。
 * @returns 検証に通らなければ null
 * @throws Error JWKS を取得できなかった
 */
export async function verifyWithdrawalToken(config: ChreeIdConfig, token: string): Promise<WithdrawalClaims | null> {
  const jwks = createRemoteJWKSet(new URL(`${config.issuer}/oauth/jwks`));
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: config.issuer,
      audience: config.clientId,
      typ: "withdrawal+jwt",
      algorithms: ["RS256"],
      clockTolerance: CLOCK_TOLERANCE_SEC,
    });
    return readClaims(payload);
  } catch (e: unknown) {
    // JWKS が取れないのはこちらの都合。null にすると 401 になり、ChreeID が届いたものとして諦めてしまう
    if (e instanceof errors.JOSEError && !JWKS_UNAVAILABLE.has(e.code)) return null;
    throw new Error(`withdrawal_token verification failed: ${config.issuer}`, { cause: e });
  }
}

/** service_user_id（ModParks の users.id）を優先し、無ければ sub（account 表の chreeid 行）で引く */
async function findUser(db: Database, claims: WithdrawalClaims) {
  if (claims.serviceUserId) return db.select().from(users).where(eq(users.id, claims.serviceUserId)).get();
  if (!claims.sub) return undefined;

  const link = await db.select({ userId: accounts.userId }).from(accounts)
    .where(and(eq(accounts.provider, CHREEID_PROVIDER), eq(accounts.providerAccountId, claims.sub))).get();
  return link ? db.select().from(users).where(eq(users.id, link.userId)).get() : undefined;
}

/**
 * 削除の問い合わせ（check）と依頼（delete）に答える。ModParks の退会は所有物があっても断らない。
 * 物理削除はしないため grace_days は返さない。
 */
export async function answerWithdrawal(db: Database, claims: WithdrawalClaims): Promise<WithdrawalAnswer> {
  const user = await findUser(db, claims);
  // 既に居ない・退会済みの利用者は消し終えたものとして受ける。再送で同じ依頼が届くため
  if (!user || user.deletedAt) return { accepted: true };
  if (claims.action === "check") return { accepted: true };

  await softDeleteUser(db, user, Date.now());
  return { accepted: true };
}
