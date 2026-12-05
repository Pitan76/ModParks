/**
 * 描画シェルを R2 へ複製する。
 *
 * シェルの正は `public/archive/`（Static Assets）で、手で二重管理はしない。
 * ここは archive ホスト単独でも開けるようにするための写しを作るだけ。
 *
 * Static Assets は Worker を起動しないため、読み出し自体は枠を消費しない。
 */
/** 複製するファイル。増やすときは public/archive/ に置いてからここへ足す */
const SHELL_FILES = [
  { path: "index.html", contentType: "text/html; charset=utf-8" },
  { path: "app.js", contentType: "text/javascript; charset=utf-8" },
  { path: "app.css", contentType: "text/css; charset=utf-8" },
  { path: "strings.json", contentType: "application/json; charset=utf-8" },
  { path: "icon.svg", contentType: "image/svg+xml" },
];

/**
 * シェルは archive のルート直下に置く。
 * データ（v1/）と混ぜないことで、スキーマ更新時に消さずに済む。
 */
function shellKey(path: string): string {
  return path;
}

/**
 * 静的ファイルを取り出す手段。パスは `/archive/app.js` のようにサイトルートからの形で渡す。
 * 本体では ASSETS バインディング、modparks-api では公開 URL への fetch を使う。
 */
export type AssetFetcher = (path: string) => Promise<Response>;

/**
 * `public/archive/` の内容を R2 へ写す。
 *
 * シェルはデータより更新頻度が低く、写せなくてもデータ生成は成立する。
 *
 * @param fetchAsset 静的ファイルの取得手段。null なら何もしない（ローカルなど）
 * @returns 複製したファイル数
 */
export async function copyShell(bucket: R2Bucket, fetchAsset: AssetFetcher | null): Promise<number> {
  if (!fetchAsset) return 0;

  let copied = 0;
  for (const file of SHELL_FILES) {
    // 1 ファイルの失敗で残りを止めない。部分的にでも新しい方がよい
    try {
      // ロゴは本体の public 直下にあるため、そちらから取る
      const source = file.path === "icon.svg" ? "/icon.svg" : `/archive/${file.path}`;
      const res = await fetchAsset(source);
      if (!res.ok) continue;

      await bucket.put(shellKey(file.path), await res.arrayBuffer(), {
        httpMetadata: { contentType: file.contentType, cacheControl: "public, max-age=300" },
      });
      copied++;
    } catch (err) {
      console.error(`[SNAPSHOT] Failed to copy shell file ${file.path}:`, err);
    }
  }

  return copied;
}
