import type { AdminContext } from "@modparks/core/admin/context";

/**
 * 管理画面の各ページが表示データを読むときの材料。以前はページ（サーバーコンポーネント）が描画時に読んでいた。
 * ページを静的に書き出すため、ブラウザが /api/app/admin/pages/:page で取りに来る。
 */
export type AdminPageContext = {
  admin: AdminContext;
  /** ページの URL のクエリ（ページ送りなど） */
  query: URLSearchParams;
  storage: R2Bucket;
  settingsKv: KVNamespace;
  chreeIdEnabled: boolean;
  /** Worker の env。設定ページが Cloudflare API と GitHub の設定値を読む */
  env: object;
};

/** ?page と ?limit を、範囲を丸めて offset まで求める */
export function pageWindow(query: URLSearchParams, defaultLimit: number) {
  const page = Math.max(1, parseInt(query.get("page") ?? "") || 1);
  const limit = Math.min(Math.max(parseInt(query.get("limit") ?? "") || defaultLimit, 10), 200);
  return { page, limit, offset: (page - 1) * limit };
}
