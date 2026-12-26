/**
 * デプロイ後の本番に GET し、各 URL が正しい Worker に届いているかを確かめる。
 * GitHub Actions からのアクセスは Cloudflare に 403 で拒否されるため、手元で実行する。
 * 存在しない ID を使うため、ダウンロード数などのデータは変わらない。
 *
 * 使い方: node scripts/smoke-test.mjs [オリジン]
 */
const ORIGIN = process.argv[2] ?? "https://modparks.pitan76.net";
const MAX_ATTEMPTS = 4;
const RETRY_DELAY_MS = 10_000;
const TIMEOUT_MS = 15_000;

/** [パス, 期待するステータス, 期待する Content-Type]。JSON の 400・404 は modparks-api に届いた印になる */
const CHECKS = [
  ["/", 200, "text/html"],
  ["/projects", 200, "text/html"],
  ["/en/projects", 200, "text/html"],
  ["/ideas", 200, "text/html"],
  ["/login", 200, "text/html"],
  ["/login.txt", 200, "text/plain"],
  ["/projects/__next._tree.txt", 200, "text/plain"],
  ["/sitemap.xml", 200, "xml"],
  ["/feed.xml?smoke=1", 200, "xml"],
  ["/api/health?smoke=1", 200, "application/json"],
  ["/api/v2/projects?limit=1", 200, "application/json"],
  ["/api/auth/session", 200, "application/json"],
  ["/api/download?versionId=smoke-test-missing", 404, "application/json"],
  ["/api/image-proxy?url=smoke-test-invalid", 400, "application/json"],
  ["/.well-known/openid-configuration?smoke=1", 200, "application/json"],
];

/** 期待どおりなら null、違えば理由を返す */
async function check([path, status, type]) {
  try {
    const res = await fetch(new URL(path, ORIGIN), {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; smoke-test)" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await res.body?.cancel();
    const actualType = res.headers.get("content-type") ?? "";
    if (res.status === status && actualType.includes(type)) return null;
    return `${path}: expected ${status} ${type}, got ${res.status} ${actualType}`;
  } catch (err) {
    return `${path}: ${err.message}`;
  }
}

async function findFailures() {
  const results = await Promise.all(CHECKS.map(check));
  return results.filter((reason) => reason !== null);
}

let failures = await findFailures();
// route の変更が全拠点に行き渡るまで少し掛かるため、間を置いて確かめ直す
for (let attempt = 1; failures.length > 0 && attempt < MAX_ATTEMPTS; attempt++) {
  await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  failures = await findFailures();
}

for (const reason of failures) console.error(`NG ${reason}`);
console.log(`${CHECKS.length - failures.length}/${CHECKS.length} passed`);
if (failures.length > 0) process.exitCode = 1;
