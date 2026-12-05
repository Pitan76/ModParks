import type { Database } from "@modparks/core/db/client";
import { oauthClients } from "@modparks/core/db/schema";
import { and, eq } from "drizzle-orm";
import { recordDeletion } from "@modparks/core/backup/tombstone";
import { generateClientId, generateClientSecret } from "@modparks/core/oauth/clients";
import { sha256Hex } from "@modparks/core/oauth/crypto";
import { DEFAULT_CLIENT_SCOPES, isOAuthScope, formatScope } from "@modparks/core/oauth/scopes";
import { deleteGrant } from "@modparks/core/oauth/grants";
import { revokeClientTokens } from "@modparks/core/oauth/tokens";

/**
 * 利用者が登録する OAuth アプリ（ModParks を IdP とするクライアント）の管理。
 * Next の Server Action と modparks-api の両方から呼ぶ。戻り値は移設前の Server Action と同じ形。
 */

export type OAuthAppInput = {
  name: string;
  description: string;
  homepageUrl: string;
  logoUrl: string;
  redirectUris: string[];
  scopes: string[];
  isConfidential: boolean;
};

export type ActionError = { success: false; error: string };

/** http は localhost の開発用途に限る。それ以外で平文に飛ばすと認可コードが盗まれる */
function validateRedirectUris(uris: string[]): string[] | null {
  if (uris.length === 0) return null;
  const cleaned: string[] = [];
  for (const raw of uris) {
    const value = raw.trim();
    if (!value) continue;
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocal)) return null;
    if (url.hash) return null;
    cleaned.push(value);
  }
  return cleaned.length > 0 ? cleaned : null;
}

function normalizeScopes(scopes: string[]): string[] {
  const valid = scopes.filter(isOAuthScope);
  return valid.length > 0 ? [...new Set(valid)] : [...DEFAULT_CLIENT_SCOPES];
}

/**
 * OAuth アプリを登録する。client_secret は confidential のときだけ発行し、
 * 平文はこの戻り値でしか返さない。
 */
export async function createOAuthApp(db: Database, userId: string, input: OAuthAppInput) {
  const redirectUris = validateRedirectUris(input.redirectUris);
  if (!redirectUris) return { success: false, error: "invalidRedirectUri" } as ActionError;
  if (!input.name.trim()) return { success: false, error: "nameRequired" } as ActionError;

  const clientId = generateClientId();
  const clientSecret = input.isConfidential ? generateClientSecret() : null;

  await db.insert(oauthClients).values({
    id: clientId,
    secretHash: clientSecret ? await sha256Hex(clientSecret) : null,
    name: input.name.trim(),
    description: input.description.trim() || null,
    homepageUrl: input.homepageUrl.trim() || null,
    logoUrl: input.logoUrl.trim() || null,
    ownerUserId: userId,
    redirectUris,
    scopes: formatScope(normalizeScopes(input.scopes)),
    isConfidential: input.isConfidential,
  });

  return { success: true as const, clientId, clientSecret };
}

export async function updateOAuthApp(db: Database, userId: string, clientId: string, input: OAuthAppInput) {
  const redirectUris = validateRedirectUris(input.redirectUris);
  if (!redirectUris) return { success: false, error: "invalidRedirectUri" } as ActionError;
  if (!input.name.trim()) return { success: false, error: "nameRequired" } as ActionError;

  await db.update(oauthClients).set({
    name: input.name.trim(),
    description: input.description.trim() || null,
    homepageUrl: input.homepageUrl.trim() || null,
    logoUrl: input.logoUrl.trim() || null,
    redirectUris,
    scopes: formatScope(normalizeScopes(input.scopes)),
  }).where(and(eq(oauthClients.id, clientId), eq(oauthClients.ownerUserId, userId)));

  return { success: true as const };
}

/**
 * シークレットを再発行する。旧シークレットは即座に使えなくなる。
 */
export async function regenerateOAuthAppSecret(db: Database, userId: string, clientId: string) {
  const client = await db.select().from(oauthClients)
    .where(and(eq(oauthClients.id, clientId), eq(oauthClients.ownerUserId, userId)))
    .get();
  if (!client) return { success: false, error: "notFound" } as ActionError;
  if (!client.isConfidential) return { success: false, error: "publicClient" } as ActionError;

  const clientSecret = generateClientSecret();
  await db.update(oauthClients)
    .set({ secretHash: await sha256Hex(clientSecret) })
    .where(eq(oauthClients.id, clientId));

  return { success: true as const, clientSecret };
}

export async function deleteOAuthApp(db: Database, userId: string, clientId: string) {
  await db.delete(oauthClients).where(and(eq(oauthClients.id, clientId), eq(oauthClients.ownerUserId, userId)));
  await recordDeletion(db, "oauth_clients", clientId);

  return { success: true as const };
}

/**
 * 連携中アプリの解除。同意を消すだけでは発行済みトークンが生き残るため、合わせて失効させる。
 */
export async function revokeOAuthConnection(db: Database, userId: string, clientId: string) {
  await revokeClientTokens(db, userId, clientId);
  await deleteGrant(db, userId, clientId);

  return { success: true as const };
}

const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every((v) => typeof v === "string");

/** API の入口から来る値は型を信用できないため、保存前に確かめる */
export function isOAuthAppInput(value: Record<string, unknown>): value is OAuthAppInput {
  return typeof value.name === "string" && typeof value.description === "string"
    && typeof value.homepageUrl === "string" && typeof value.logoUrl === "string"
    && isStringArray(value.redirectUris) && isStringArray(value.scopes) && typeof value.isConfidential === "boolean";
}
