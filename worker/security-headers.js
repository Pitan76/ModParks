/**
 * 本体が配る HTML に付けるセキュリティヘッダ。以前は next.config.ts の headers() が付けていたが、
 * 静的書き出しでは使えないため、配信する Worker が付ける。
 */
import { CSP_IMG_SRC } from "../src/lib/config/imageHosts.ts";

const adHosts = [
  "https://googlesyndication.com https://*.googlesyndication.com",
  "https://googleadservices.com https://*.googleadservices.com",
  "https://doubleclick.net https://*.doubleclick.net",
  "https://adtrafficquality.google https://*.adtrafficquality.google",
  "https://google-analytics.com https://*.google-analytics.com",
  "https://googletagmanager.com https://*.googletagmanager.com",
  // 広告配信・同意管理(Funding Choices)・広告用 iframe が google.com 直下にある
  "https://google.com https://*.google.com",
].join(" ");

const CSP = [
  "default-src 'self'",
  // gstatic はダッシュボードのグラフ (Google Charts) のローダーと、
  // ローダーが後から読む描画スクリプト・スタイルの配信元
  `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://static.cloudflareinsights.com https://www.gstatic.com ${adHosts}`,
  "style-src 'self' 'unsafe-inline' https://www.gstatic.com",
  // 画像の配信元一覧は lib/config/imageHosts.ts に集約している。
  // プロキシ要否の判定（lib/utils/imageProxy.ts）と同じ定義を使うことで、
  // 「直接読み込むと判定したのに CSP に弾かれる」食い違いを防ぐ。
  // ここに無いホストの画像は /api/image-proxy 経由（= 'self'）で表示される。
  `${CSP_IMG_SRC} ${adHosts}`,
  "font-src 'self' data:",
  "connect-src 'self' https:",
  // 'self' はダウンロード処理が非表示 iframe で /api/download を開くために必要。
  // frame-src を明示すると default-src 'self' は継承されないので省略できない
  `frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com ${adHosts}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const DOCUMENT_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "Content-Security-Policy": CSP,
};

/** 変更できるヘッダで包み直し、HTML の応答にだけセキュリティヘッダを付ける */
export function withSecurityHeaders(res) {
  const type = res.headers.get("content-type") ?? "";
  if (!type.startsWith("text/html")) return res;
  const out = new Response(res.body, res);
  for (const [key, value] of Object.entries(DOCUMENT_HEADERS)) out.headers.set(key, value);
  return out;
}
