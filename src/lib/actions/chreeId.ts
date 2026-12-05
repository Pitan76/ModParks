"use server";

import { getAuthenticatedDb } from "@/lib/auth-helpers";
import { chreeIdConfig } from "@/lib/chreeid/client";
import { startChreeIdClaim as coreStartChreeIdClaim, type ClaimResult } from "@modparks/core/chreeid/claim";

/**
 * ChreeID 引き取りの Server Action。本体は core/chreeid/claim.ts にあり、
 * 画面は modparks-api の /api/app/chreeid/claim から同じ本体を呼んでいる。
 */
export async function startChreeIdClaim(): Promise<ClaimResult> {
  const { db, userId } = await getAuthenticatedDb();

  return coreStartChreeIdClaim(chreeIdConfig(), db, userId);
}
