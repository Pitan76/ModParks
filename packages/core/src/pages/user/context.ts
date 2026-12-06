import type { Database } from "@modparks/core/db/client";

/**
 * ログインが必要な画面が表示データを読むときの材料。以前はページ（サーバーコンポーネント）が描画時に読んでいた。
 * ページを静的に書き出すため、ブラウザが /api/app/pages/:page で取りに来る。
 */
export type UserPageContext = {
  db: Database;
  userId: string;
  /** ページの URL のクエリと、パスに含まれる値（slug など） */
  query: URLSearchParams;
  settingsKv: KVNamespace;
  /** R2 の公開 URL。ファイルが R2 にあるか（外部リンクでないか）の判定に使う */
  r2PublicUrl: string;
  /** 運営の CurseForge コンソールキーが設定済みか（単体 URL からのインポートに使う） */
  curseforgeConsoleKeySet: boolean;
};
