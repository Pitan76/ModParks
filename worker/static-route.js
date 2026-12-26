/**
 * 静的に書き出した HTML を、URL からどのファイルで返すかを決める（middleware.ts の置き換え）。
 *
 * 書き出しは言語ごとに `/ja/...`・`/en/...` のファイルになる。URL は従来のまま保つため、
 * - 既定言語（ja）の公開ページは接頭辞なしが正。`/ja/...` は 301 で接頭辞なしへ寄せる
 * - 非公開の画面（UNPREFIXED_ROUTES）は接頭辞なしに統一し、言語は Cookie で決める
 * - HTML の無い詳細ページ（下書き・非公開・ビルド後の新規）は、ルートごとの空の画面（`_`）で返す
 * src/lib/i18n/unprefixedRoutes.ts と同じ値を持つ。片方を変えたらもう片方も直すこと。
 */
import { DEFAULT_LOCALE, LOCALES } from "./locale.js";

export const UNPREFIXED_ROUTES = [
  "/admin",
  "/settings",
  "/dashboard",
  "/notifications",
  "/projects/new",
  "/projects/import",
  "/projects/manage",
  "/ideas/new",
  "/oauth",
];

/**
 * 動的なパスと、その空の画面。空の画面は URL を読んで API から中身を取るので、どの値でも同じ HTML でよい。
 * 先に一致したものを使うため、長いパターンを先に置く。
 */
const SHELL_ROUTES = [
  [/^\/projects\/[^/]+\/versions\/new$/, "/projects/_/versions/new"],
  [/^\/projects\/[^/]+\/versions\/[^/]+$/, "/projects/_/versions/_"],
  [/^\/projects\/[^/]+\/edit$/, "/projects/_/edit"],
  [/^\/projects\/[^/]+$/, "/projects/_"],
  [/^\/ideas\/[^/]+$/, "/ideas/_"],
  [/^\/lists\/[^/]+$/, "/lists/_"],
  [/^\/profile\/[^/]+$/, "/profile/_"],
  [/^\/admin\/trust\/[^/]+$/, "/admin/trust/_"],
];

/**
 * 書き出した HTML では転送できないページ（旧 URL・入口だけのページ）の転送先。
 * 以前はページの redirect() が 307 で返していたので同じ状態コードにする。
 */
const REDIRECTS = {
  "/settings": "/settings/profile",
  "/settings/api-keys": "/settings/developer",
};

/** `/en/foo` を { locale, pathname: "/foo" } に分解する。接頭辞が無ければ locale は null */
export function splitLocalePrefix(pathname) {
  for (const locale of LOCALES) {
    if (pathname === `/${locale}`) return { locale, pathname: "/" };
    if (pathname.startsWith(`/${locale}/`)) return { locale, pathname: pathname.slice(locale.length + 1) };
  }
  return { locale: null, pathname };
}

export function isUnprefixedRoute(pathname) {
  return UNPREFIXED_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

/** 末尾のスラッシュを落とす（ルートの "/" はそのまま） */
const trimSlash = (pathname) => (pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname);

const withLocale = (locale, pathname) => `/${locale}${pathname === "/" ? "" : pathname}`;

/** 動的なパスなら、その空の画面のパス（言語を除く）。該当しなければ null */
export function shellPathOf(pathname) {
  for (const [pattern, shell] of SHELL_ROUTES) {
    if (pattern.test(pathname)) return shell;
  }
  return null;
}

/**
 * URL から、転送するか・どの HTML を返すかを決める。
 * @param {URL} url
 * @param {string} cookieLocale Cookie の表示言語（無効なら呼び出し側で既定に倒した値）
 * @returns {{ redirect: { location: string, status: number }, locale: string }
 *   | { asset: string, shell: string | null, locale: string }}
 */
export function resolveStaticRoute(url, cookieLocale) {
  const { locale: prefix, pathname: raw } = splitLocalePrefix(url.pathname);
  const pathname = trimSlash(raw);

  const target = REDIRECTS[pathname];
  if (target) return { redirect: { location: target + url.search, status: 307 }, locale: prefix ?? cookieLocale };

  if (isUnprefixedRoute(pathname)) {
    // `/en/settings` のような接頭辞つきは接頭辞なしへ寄せる。言語はここで確定するので Cookie に残す
    if (prefix) return { redirect: { location: pathname + url.search, status: 307 }, locale: prefix };
    return { asset: withLocale(cookieLocale, pathname), shell: shellOrNull(cookieLocale, pathname), locale: cookieLocale };
  }

  // 既定言語は接頭辞なしが正。古い被リンクは 301 で寄せ、リンク評価を引き継ぐ
  if (prefix === DEFAULT_LOCALE) return { redirect: { location: pathname + url.search, status: 301 }, locale: DEFAULT_LOCALE };

  const locale = prefix ?? DEFAULT_LOCALE;
  return { asset: withLocale(locale, pathname), shell: shellOrNull(locale, pathname), locale };
}

/**
 * 画面遷移用のデータ（.txt）の URL を、ページのパスとファイル名の残りに分ける。該当しなければ null。
 * `/login.txt`・`/index.txt`（トップ）・`/login/__next._tree.txt` の 3 通りがある
 */
function splitDataPath(pathname) {
  if (pathname === "/index.txt") return { page: "/", suffix: ".txt" };

  const match = /^(.*)(\/__next\.[^/]+\.txt)$/.exec(pathname) ?? /^(.+)(\.txt)$/.exec(pathname);
  return match && { page: match[1] || "/", suffix: match[2] };
}

/**
 * 接頭辞なしの URL に対する画面遷移用のデータを、言語ごとのファイルに対応づける。
 * 転送するページは null にする（ブラウザが通常の読み込みに切り替え、転送に従う）。
 * @param {URL} url
 * @param {string} cookieLocale
 * @returns {{ asset: string, renderedPath: string } | null}
 */
export function resolveDataRoute(url, cookieLocale) {
  const data = splitDataPath(url.pathname);
  if (!data) return null;

  const route = resolveStaticRoute(new URL(data.page, url), cookieLocale);
  if (route.redirect) return null;
  // ASSETS は $ を %24 に直す転送（307）を返すため、先に直しておく
  return { asset: (route.asset + data.suffix).replaceAll("$", "%24"), renderedPath: route.asset };
}

function shellOrNull(locale, pathname) {
  const shell = shellPathOf(pathname);
  return shell ? withLocale(locale, shell) : null;
}
