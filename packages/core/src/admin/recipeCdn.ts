/**
 * modparks-recipe（レシピCDN）の管理者用 API。
 * シークレットはサーバー側にしか無いため、管理画面はこの経路を通して叩く。
 * 呼び出し側で管理者であることを確かめてから呼ぶ。
 */
export type RecipeCdnAdmin = { cdnUrl: string; secret: string };

/** 管理画面が使える操作。任意のパスを中継しないよう、ここに挙げたものだけを受ける */
export const RECIPE_ADMIN_OPS = [
  "reindex", "purge", "sweep-ingests", "clean", "seed-versions", "gc-images", "ls", "render3d",
  "identities", "limits", "limits-set", "limits-reset-quota", "limits-release",
] as const;
export type RecipeAdminOp = (typeof RECIPE_ADMIN_OPS)[number];

export const isRecipeAdminOp = (value: string): value is RecipeAdminOp => (RECIPE_ADMIN_OPS as readonly string[]).includes(value);

type Input = Record<string, unknown>;
type Target = { path: string; params: Record<string, string> } | { error: string };

const str = (value: unknown) => (typeof value === "string" ? value : "");
/**
 * パスに埋める値。1 セグメントずつ符号化する。
 * `.` と `..` は URL の正規化で上の階層へ解決され、別の管理操作を叩けてしまうため空として扱う（呼び出し側で断る）。
 */
function seg(value: string): string {
  const parts = value.split("/");
  if (parts.some((p) => p === "." || p === "..")) return "";
  return parts.map(encodeURIComponent).join("/");
}
/** 空の値は送らない（CDN 側で「変更しない」と区別するため） */
const compact = (params: Record<string, string>) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== ""));

function namespaceTarget(op: RecipeAdminOp, input: Input): Target | null {
  // ネームスペースは / を含まない 1 セグメント
  const ns = str(input.namespace) ? encodeURIComponent(str(input.namespace)) : "";
  const safeNs = ns === "." || ns === ".." ? "" : ns;
  if (op === "purge") return safeNs ? { path: `/admin/purge/${safeNs}`, params: {} } : { error: "Namespace is required" };
  if (op === "clean") {
    const folder = seg(str(input.folder));
    return safeNs && folder ? { path: `/admin/clean/${safeNs}/${folder}`, params: {} } : { error: "Namespace and folder are required" };
  }
  if (op === "render3d") {
    const path = seg(str(input.path));
    return safeNs && path ? { path: `/admin/render3d/${safeNs}/${path}`, params: compact({ format: str(input.format) }) } : { error: "Namespace and path are required" };
  }
  return null;
}

function limitsTarget(op: RecipeAdminOp, input: Input): Target | null {
  const identity = str(input.identity);
  if (op === "identities") return { path: "/admin/identities", params: compact({ q: str(input.q) }) };
  if (op === "limits") return { path: "/admin/limits", params: { identity } };
  if (op === "limits-set") return { path: "/admin/limits/set", params: compact({ identity, ns: str(input.ns), daily: str(input.daily) }) };
  if (op === "limits-reset-quota") return { path: "/admin/limits/reset-quota", params: { identity } };
  if (op === "limits-release") return { path: "/admin/limits/release", params: { ns: str(input.ns) } };
  return null;
}

/** 操作と入力から、CDN の管理 API のパスとクエリを決める */
export function recipeAdminTarget(op: RecipeAdminOp, input: Input): Target {
  const special = namespaceTarget(op, input) ?? limitsTarget(op, input);
  if (special) return special;
  if (op === "gc-images") return { path: "/admin/gc-images", params: input.apply === true ? { delete: "1" } : {} };
  if (op === "ls") return { path: "/admin/ls", params: compact({ prefix: str(input.prefix), limit: typeof input.limit === "number" ? String(input.limit) : "", cursor: str(input.cursor) }) };
  return { path: `/admin/${op}`, params: {} };
}

/** URL を組み立てる。シークレットはクエリで渡す（CDN 側の約束） */
export function recipeAdminUrl(cdn: RecipeCdnAdmin, path: string, params: Record<string, string>): string {
  const url = new URL(path, cdn.cdnUrl);
  url.searchParams.set("secret", cdn.secret);
  for (const [key, val] of Object.entries(params)) url.searchParams.set(key, val);
  return url.toString();
}

/** 画像は JSON で返らないため、SVG は本文、PNG は data URL にして返す */
async function readImage(res: Response) {
  if ((res.headers.get("content-type") || "").includes("image/svg+xml")) return { success: true, format: "svg", data: await res.text() };

  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return { success: true, format: "png", data: `data:image/png;base64,${btoa(binary)}` };
}

/**
 * 管理 API を呼ぶ。失敗はメッセージへ畳む。
 * 管理画面は「実行してログに1行出す」形なので、例外のままだと画面が落ちるため。
 */
export async function callRecipeAdmin(cdn: RecipeCdnAdmin, op: RecipeAdminOp, input: Input) {
  const target = recipeAdminTarget(op, input);
  if ("error" in target) return target;

  let res: Response;
  try {
    res = await fetch(recipeAdminUrl(cdn, target.path, target.params), { method: "GET" });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to call recipe admin API" };
  }
  if (!res.ok) return { error: `API failed: ${res.status} ${res.statusText} - ${await res.text()}` };
  if (op === "render3d") return readImage(res);
  if (res.headers.get("content-type")?.includes("application/json")) return { success: true, data: await res.json() };
  return { success: true, data: { message: await res.text() } };
}
