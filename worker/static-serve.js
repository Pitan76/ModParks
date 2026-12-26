/**
 * 静的に書き出した本体（Next の output: "export"）を配る。
 * URL と HTML ファイルの対応は static-route.js が決め、ここは ASSETS から読んで返すだけ。
 */
import { LOCALE_COOKIE, readLocaleCookie } from "./locale.js";
import { resolveDataRoute, resolveStaticRoute } from "./static-route.js";
import { withSecurityHeaders } from "./security-headers.js";

/** 拡張子付きのパスと Next の配布物は、そのままのパスでファイルを返す */
function isFilePath(pathname) {
  return pathname.startsWith("/_next/") || /\.[a-z0-9]+$/i.test(pathname);
}

const localeCookie = (locale) => `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=lax`;

/** ASSETS から 1 つ読む。読めなければ null（404 を呼び出し側で扱う） */
async function fetchAsset(env, url, pathname) {
  const res = await env.ASSETS.fetch(new URL(pathname, url));
  return res.status === 404 ? null : res;
}

/**
 * HTML の応答。公開ページは URL が言語の正なので、次に接頭辞なしの画面へ移ったときのために Cookie へ写す。
 * @param {Response} res
 */
function htmlResponse(res, locale, status = res.status) {
  const out = new Response(res.body, { status, headers: res.headers });
  out.headers.append("Set-Cookie", localeCookie(locale));
  return withSecurityHeaders(out);
}

/**
 * 拡張子付きのパス。そのままのパスに無ければ、画面遷移用のデータとして言語ごとのファイルを探す。
 * 言語の接頭辞を補ったことはヘッダで伝える。無いと Next が URL から言語や slug を読み違える
 */
async function serveFile(req, url, env) {
  const file = await env.ASSETS.fetch(req);
  if (file.status !== 404) return file;

  const route = resolveDataRoute(url, readLocaleCookie(req, url));
  const data = route && await fetchAsset(env, url, route.asset);
  if (!data) return file;

  const out = new Response(data.body, data);
  out.headers.set("x-nextjs-rewritten-path", route.renderedPath);
  return out;
}

/**
 * @param {Request} req
 * @param {URL} url
 * @param {{ ASSETS: Fetcher }} env
 */
export async function serveStatic(req, url, env) {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405 });
  if (isFilePath(url.pathname)) return serveFile(req, url, env);

  const route = resolveStaticRoute(url, readLocaleCookie(req, url));
  if (route.redirect) {
    return new Response(null, {
      status: route.redirect.status,
      headers: { Location: route.redirect.location, "Set-Cookie": localeCookie(route.locale) },
    });
  }

  const page = await fetchAsset(env, url, route.asset);
  if (page) return htmlResponse(page, route.locale);

  // HTML の無い詳細ページ（下書き・非公開・ビルド後の新規）は空の画面を返し、ブラウザが API から中身を取る
  const shell = route.shell && await fetchAsset(env, url, route.shell);
  if (shell) return htmlResponse(shell, route.locale);

  const notFound = await fetchAsset(env, url, "/404");
  if (notFound) return htmlResponse(notFound, route.locale, 404);
  return new Response("Not Found", { status: 404 });
}
