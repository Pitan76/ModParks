import type { Database } from "@modparks/core/db/client";
import type { ChreeIdConfig } from "@modparks/core/chreeid/client";
import { requestChreeIdClaimUrl } from "@modparks/core/chreeid/provision";

export type ClaimResult =
  | { success: true; claimUrl: string }
  | { success: true; alreadyClaimed: true }
  | { success: false; error: "NOT_CONFIGURED" | "CLAIM_FAILED" };

/**
 * 本人を ChreeID の引き取り画面へ送るための URL を取る。
 * ModParks のアカウントはそのまま残り、引き取ったあとは ChreeID でもログインできる。
 */
export async function startChreeIdClaim(config: ChreeIdConfig | null, db: Database, userId: string): Promise<ClaimResult> {
  if (!config) return { success: false, error: "NOT_CONFIGURED" };

  let claimUrl: string | null;
  // 外部（ChreeID）との通信の失敗を、画面に出せる結果へ変える
  try {
    claimUrl = await requestChreeIdClaimUrl(config, db, userId);
  } catch (e: unknown) {
    console.warn("[ChreeID] claim url failed:", userId, e);
    return { success: false, error: "CLAIM_FAILED" };
  }

  if (claimUrl === null) return { success: true, alreadyClaimed: true };
  return { success: true, claimUrl };
}
