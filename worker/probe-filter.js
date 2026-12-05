/**
 * 脆弱性スキャナの探索アクセスを、Next を読み込む前に 404 で返す。
 *
 * /.svn/entries や /wp-login.php のような要求は、このサイトに存在しえないのに
 * 素通しすると Next の 404 ページ描画まで走り、1 件ごとに CPU 上限を超える。
 * サイトの URL はどれもこの形を取らないため、パスの形だけで判定してよい。
 */

/** 先頭がドットのセグメント（.git・.env・.svn など）。/.well-known だけは仕様上の正規の置き場 */
const DOT_SEGMENT = /\/\.(?!well-known(\/|$))[^/]*/;

/** サーバーサイドスクリプトやバックアップの拡張子。このサイトは配信しない */
const PROBE_EXTENSION = /\.(php\d?|aspx?|jsp|cgi|pl|env|bak|old|orig|sql|swp|ini|log|cfg|conf|yml|yaml)$/i;

/** 定番の管理画面・CMS のパス */
const PROBE_SEGMENT = /\/(wp-admin|wp-content|wp-includes|wp-json|xmlrpc|phpmyadmin|pma|cgi-bin|vendor\/phpunit)(\/|$)/i;

/**
 * /api/ の下は拡張子では判定しない。/api/download や /api/r2 は利用者が上げた任意の名前の
 * ファイル（config.yml など）を配るため。
 * @returns 探索アクセスなら true
 */
export function isProbePath(pathname) {
  if (DOT_SEGMENT.test(pathname) || PROBE_SEGMENT.test(pathname)) return true;
  return !pathname.startsWith("/api/") && PROBE_EXTENSION.test(pathname);
}

/** 本文は空にする。404 ページを返す意味が無く、描画も転送量も省きたいため */
export function probeResponse() {
  return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=86400" } });
}
