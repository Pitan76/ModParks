import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import path from "path";
import { readFileSync } from "fs";
import { parse as parseToml } from "smol-toml";

const withNextIntl = createNextIntlPlugin("./src/lib/i18n/request.ts");

/**
 * wrangler.toml の [vars] にある NEXT_PUBLIC_* をビルドへ渡す。
 *
 * NEXT_PUBLIC_* は `next build` を実行した環境の値がブラウザ用の JS に焼き込まれる。
 * [vars] は Worker の実行時の変数で、ビルド時には存在しない。そのため CI のビルドでは
 * 未設定のまま焼き込まれ、ブラウザでは process.env が空なので値が常に undefined に
 * なっていた。広告の読み込み（NEXT_PUBLIC_ADS_MODE）が一切行われず、画像の縮小配信
 * （NEXT_PUBLIC_IMAGE_TRANSFORM）なども効いていなかった。
 *
 * 値の正本は wrangler.toml の 1 箇所に保つ。既に環境にある変数は上書きしない。
 * ローカル開発では .env.local の値（localhost など）を使う必要があるため。
 */
function publicVarsFromWrangler(): Record<string, string> {
  const toml = parseToml(readFileSync(path.join(__dirname, "wrangler.toml"), "utf8")) as { vars?: Record<string, unknown> };
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(toml.vars ?? {})) {
    if (key.startsWith("NEXT_PUBLIC_") && typeof value === "string" && process.env[key] === undefined) vars[key] = value;
  }

  return vars;
}

const nextConfig: NextConfig = {
  // 全ページを静的に書き出し、本体の Worker（worker-wrapper.js）が配る。
  // 動的な値はブラウザが modparks-api から取る。セキュリティヘッダは worker/security-headers.js が付ける
  output: "export",
  env: publicVarsFromWrangler(),
  typescript: {
    // 型チェックはビルドの直列区間で 36 秒を占めており、デプロイの待ち時間に直結していた。
    // ビルドからは外し、CI では typecheck ジョブ（npm run typecheck）を並列に流して担保する。
    // ローカルはエディタの言語サーバが常時チェックしているため二重実行になっていた。
    ignoreBuildErrors: true,
  },
  experimental: {
    // ビルド時は本番 D1 を remote で読む（src/lib/db-build.ts）。並列が多すぎると D1 が internal error を返すため、
    // 同時に描画するページ数を絞り、一時的な失敗はページ単位で再試行する
    cpus: 2,
    staticGenerationMaxConcurrency: 4,
    staticGenerationRetryCount: 3,
    optimizePackageImports: ["@mui/icons-material", "@mui/material"],
    // Turbopack の dev 永続キャッシュ（Next 16 でデフォルト有効）を無効化する。
    // このリポジトリが置かれている E: は exFAT で、reparse point も NTFS の
    // rename セマンティクスも持たないため、キャッシュストアの commit が
    // 「アクセスが拒否されました (os error 5)」で失敗する。一度失敗すると
    // ストアがロックされたままになり、以降 Persisting/Compaction failed を
    // 延々と吐き続けてキャッシュも残らない。
    // 無効化しても失うのは dev サーバー再起動をまたいだ再利用だけで、
    // セッション中のメモリキャッシュは効いたままなので編集時の速度は変わらない。
    // リポジトリを NTFS に移せばこの行は不要になる。
    turbopackFileSystemCacheForDev: false,
  },
  images: {
    // 静的書き出しでは画像最適化サーバーが無い。縮小配信は lib/utils/imageUrl.ts の変換が担う
    unoptimized: true,
    // GitHub アバター & R2 ファイルを許可
    remotePatterns: [
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
      },
      {
        protocol: "https",
        hostname: "*.r2.cloudflarestorage.com",
      },
      {
        // R2 カスタムドメイン（R2_PUBLIC_URL）
        protocol: "https",
        hostname: "files.modparks.pitan76.net",
      },
    ],
  },
  webpack: (config) => {
    config.resolve.symlinks = false;
    return config;
  },

};

export default withNextIntl(nextConfig);
