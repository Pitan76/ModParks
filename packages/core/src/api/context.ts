import type { Database } from "../db/client";
import type { UserNotifyContext } from "../notifications/dispatch";

/**
 * 公開 API のハンドラが受け取る資源。
 *
 * Next のルートハンドラと Hono(workers/api) の両方から呼ぶため、
 * バインディングは呼び出し側が取り出して渡す。
 */
export type ApiContext = { db: Database; kv: KVNamespace };

/** ログイン中の閲覧者。isAdmin は呼び出し側の方式（Next はセッションのロール、Hono は DB）で決める */
export type ApiSession = { userId: string; isAdmin: boolean };

/**
 * ログインや通知を伴うハンドラが受け取る資源。
 *
 * セッションの読み方と通知の送り手は Next と Hono で異なるため、関数として受け取る。
 * 使わない経路で余計な処理をしないよう、どちらも呼ばれたときにだけ解決する。
 */
export type AuthedApiContext = ApiContext & {
  readSession: () => Promise<ApiSession | null>;
  notify: () => Promise<UserNotifyContext>;
};
