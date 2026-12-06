import { defineConfig } from "vitest/config";

/**
 * 対象は DB や Next のランタイムに依存しない純粋ロジックのみ。
 * I/O を含む層はここでは扱わない（境界を跨ぐとテストが環境に依存するため）。
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["src/lib/**/*.test.ts", "test/**/*.test.ts"],
    environment: "node",
    // 既定の forks はファイルごとにプロセスを起こし、Windows では起動だけで数秒かかるため threads にする
    pool: "threads",
  },
});
