import { LOCALE_COOKIE } from "./locale.js";
import { isCacheableRequest, resolveLocale, variantKey } from "./html-key.js";
import { matchCachedHtml, putCachedHtml } from "./html-cache.js";
import { readStoredHtml, storeRenderedHtml } from "./html-store.js";

/**
 * 公開ページを SSR なしで返すための 2 層キャッシュ。
 *
 * 1 リクエストの CPU 上限に対して Next.js の描画は桁が足りないため、
 * 同じページを 2 回以上描画させない。最初の閲覧者が描画した結果を colo キャッシュと KV の
 * 両方へ書き、以降はどの colo からもキャッシュで返す。
 *
 * Cron での事前描画は廃止した。Cron も 10ms の上限を受けるため、描画が毎回途中で
 * 打ち切られ、KV へ 1 件も保存できていなかった（memo/REPORT-1205.md）。
 */

export { isCacheableRequest };

/** 共有してよい応答の種類。ページに加えてクローラー向けの生成物も含める */
const STORABLE_TYPES = ["text/html", "text/plain", "application/xml", "text/xml"];

function isStorable(res) {
  if (res.status !== 200) return false;
  const type = res.headers.get("content-type") || "";

  return STORABLE_TYPES.some((allowed) => type.includes(allowed));
}

/**
 * 保存済みの応答を、この閲覧者へ返す形に戻す。
 *
 * 共有キャッシュ向けの指示はブラウザへ持ち出さない。Set-Cookie を伴う応答を
 * 中継機に共有させないため。
 */
function toClientResponse(res, locale, source) {
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", "private, no-cache, no-store, max-age=0, must-revalidate");
  headers.set("x-mp-html-cache", source);

  const isHtml = (headers.get("content-type") || "").includes("text/html");
  if (isHtml) headers.append("Set-Cookie", `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=lax`);

  return new Response(res.body, { status: res.status, headers });
}

/**
 * キャッシュから返せるなら返す。返せなければ null。
 *
 * colo キャッシュ → KV の順に見て、KV で拾えたぶんは colo にも写しておく。
 */
export async function serveCachedHtml(req, url, env, ctx) {
  const key = variantKey(req, url);
  const locale = resolveLocale(req, url);

  const cached = await matchCachedHtml(url.origin, key);
  if (cached) return toClientResponse(cached, locale, "hit");

  const stored = await readStoredHtml(env.SETTINGS_KV, key);
  if (!stored) return null;

  const [toCache, toClient] = stored.body.tee();
  ctx.waitUntil(putCachedHtml(url.origin, key, new Response(toCache, { status: 200, headers: stored.headers })));

  return toClientResponse(new Response(toClient, { status: 200, headers: stored.headers }), locale, "kv");
}

/**
 * 描画した応答を colo キャッシュと KV へ写しつつ、閲覧者へ返す複製を作る。
 *
 * ここへ来るのは serveCachedHtml が KV でも見つけられなかった要求だけなので、
 * KV への書き込みは毎回行ってよい。
 */
export function cacheRenderedHtml(ctx, req, url, res, kv) {
  if (!isStorable(res)) return res;

  const key = variantKey(req, url);
  const [toCache, rest] = res.body.tee();
  const [toStore, toClient] = rest.tee();
  const init = { status: res.status, headers: res.headers };
  ctx.waitUntil(putCachedHtml(url.origin, key, new Response(toCache, init)));
  ctx.waitUntil(storeRenderedHtml(kv, key, new Response(toStore, init)));

  return new Response(toClient, init);
}
