import type { Database } from "@modparks/core/db/client";
import type { ChreeIdConfig } from "@modparks/core/chreeid/client";
import type { ChallengeStore, RpContext } from "@modparks/core/settings/passkeys";

/**
 * Auth.js の設定を組み立てるのに要る部品。Next（auth() を使う画面）と modparks-api（/api/auth/*）が
 * それぞれの取り出し方で揃えて渡す。core はアンビエントな環境に触れない。
 */

/** リクエストに紐づく値。Next は headers()/cookies() から、Hono は Context から読む */
export type AuthRequestContext = {
  clientIp: string;
  /** 「このブラウザを記憶する」の Cookie の値 */
  trustedDeviceToken: string | undefined;
  rp: RpContext;
  /** パスキーログインのチャレンジ（webauthn_challenge_auth） */
  challenge: ChallengeStore;
};

export type OAuthPair = { id: string | undefined; secret: string | undefined };

export type ProviderSecrets = {
  github: OAuthPair;
  google: OAuthPair;
  resendKey: string | undefined;
  chreeId: ChreeIdConfig | null;
};

export type AuthDeps = {
  db: Database;
  settingsKv: KVNamespace;
  /** modparks-auth（bcrypt・TOTP・WebAuthn）。Next は取得が非同期なので遅延させる */
  authWorker: () => Promise<Fetcher>;
  secrets: ProviderSecrets;
  request: () => Promise<AuthRequestContext>;
  /** 応答後に回す処理。Next は after()、modparks-api は waitUntil */
  defer: (task: () => Promise<unknown>) => void;
};
