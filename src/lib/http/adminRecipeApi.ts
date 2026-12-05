import type { RecipeAdminOp } from "@modparks/core/admin/recipeCdn";
import { sendAppAction, type LooseUnion } from "@/lib/http/appApi";

/**
 * レシピCDNの管理操作のブラウザ側。以前の Server Action（lib/actions/adminRecipe.ts・adminRecipeLimits.ts）と
 * 同じ名前・引数・戻り値。失敗は { error } で返る。
 */
/** 画面は Server Action の頃と同じく res.error・res.data をそのまま読むため、緩い合併型で返す */
type OpResult<T = unknown> = LooseUnion<{ success: true; data: T } | { error: string }>;

/** レシピCDN上の投稿者。 */
export type RecipeIdentity = { id: string; display_name: string; owned: number };

/** 所有している namespace の1件。 */
export type RecipeOwnedNamespace = { ns: string; trust: string; claimed_at: string };

/** identity に適用されている上限と使用状況。`-1` は無制限。 */
export type RecipeLimits = {
  identityId: string;
  day: string;
  used: number;
  limits: { nsLimit: number; dailyLimit: number };
  namespaces: RecipeOwnedNamespace[];
};

const op = <T = unknown>(name: RecipeAdminOp, input: object = {}) => sendAppAction<OpResult<T>>(`/api/app/admin/recipe/${name}`, "POST", input);

export const reindexRecipesAction = () => op("reindex");

export const purgeRecipeCacheAction = (namespace: string) => op("purge", { namespace });

export const sweepIngestsAction = () => op("sweep-ingests");

export const cleanNamespaceFolderAction = (namespace: string, folder: string) => op("clean", { namespace, folder });

export const seedAssetVersionsAction = () => op("seed-versions");

/** @param apply true なら実際に削除します。false なら件数を数えるだけです */
export const gcImageCacheAction = (apply: boolean) => op("gc-images", { apply });

export const listR2ObjectsAction = (prefix?: string, limit?: number, cursor?: string) => op("ls", { prefix, limit, cursor });

export const render3dIconAction = (namespace: string, path: string, format?: "svg" | "png") =>
  sendAppAction<LooseUnion<{ success: true; format: "svg" | "png"; data: string } | { error: string }>>("/api/app/admin/recipe/render3d", "POST", { namespace, path, format });

/** CDN は { identities } で返すため、移設前と同じく配列だけを取り出す */
export async function findRecipeIdentitiesAction(query: string): Promise<OpResult<RecipeIdentity[]>> {
  const res = await op<{ identities?: RecipeIdentity[] }>("identities", { q: query });
  if (res.error !== undefined) return { error: res.error } as OpResult<RecipeIdentity[]>;
  return { success: true, data: res.data?.identities ?? [] } as OpResult<RecipeIdentity[]>;
}

export const getRecipeLimitsAction = (identityId: string) => op<RecipeLimits>("limits", { identity: identityId });

/** 空文字は「変更しない」、`default` は既定値へ戻す、`-1` は無制限です */
export const setRecipeLimitsAction = (identityId: string, nsLimit: string, dailyLimit: string) =>
  op("limits-set", { identity: identityId, ns: nsLimit, daily: dailyLimit });

export const resetRecipeQuotaAction = (identityId: string) => op("limits-reset-quota", { identity: identityId });

/** 解除した namespace は次に投稿した人が先着で確保します */
export const releaseRecipeNamespaceAction = (namespace: string) => op("limits-release", { ns: namespace });
