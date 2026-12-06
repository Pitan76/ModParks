import { sendAppAction } from "@/lib/http/appApi";

/**
 * お気に入りの切り替え（ブラウザ側）。以前の Server Action（lib/actions/favorite.ts）と同じ名前・引数・戻り値。
 */
export const togglePostFavorite = (postId: string) =>
  sendAppAction<{ success: boolean; favorited?: boolean; error?: string }>(`/api/app/posts/${encodeURIComponent(postId)}/favorite`, "POST");

const COOKIE_NAME = "favorites";
/** Cookie が肥大化しないよう、古いものから押し出す */
const MAX_COOKIE_FAVORITES = 50;
const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 365;

/** 未ログインのお気に入り（ページの表示で、お気に入り済みかを判定するのにも使う） */
export function readCookieFavorites(): string[] {
  const raw = document.cookie.split("; ").find((part) => part.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(raw));
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    // 壊れた Cookie は空として扱い、次の保存で上書きする
    return [];
  }
}

/**
 * 未ログイン時のお気に入り。Cookie はサーバーで読まないため、ブラウザだけで完結させる
 * （以前は Server Action で書いていたが、そのために Worker を起こす必要は無い）。
 */
export async function toggleCookieFavorite(projectId: string): Promise<{ success: true; favorited: boolean }> {
  let list = readCookieFavorites();
  const favorited = !list.includes(projectId);
  list = favorited ? [...list, projectId].slice(-MAX_COOKIE_FAVORITES) : list.filter((id) => id !== projectId);

  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(JSON.stringify(list))}; path=/; max-age=${COOKIE_MAX_AGE_SEC}; samesite=lax`;
  return { success: true, favorited };
}
