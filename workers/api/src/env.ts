import type { AiBinding } from "@modparks/core/db/client";

/**
 * modparks-api Worker のバインディング定義。
 *
 * メイン Worker と同じ D1 / KV / R2 を名前で参照する。バインディングは
 * ハンドラの env から取り、core へは引数で渡す（core はアンビエントに
 * 環境へ触らない規約のため）。
 */
export interface ApiWorkerEnv {
  DB: D1Database;
  SETTINGS_KV: KVNamespace;
  modparks_storage: R2Bucket;
  /** 静的スナップショットの公開専用バケット。日次バックアップの後段で書き出す */
  modparks_static: R2Bucket;
  AI?: AiBinding;
  NEXT_PUBLIC_APP_URL: string;
  R2_PUBLIC_URL: string;
  /**
   * セッション Cookie の復号鍵。**メイン Worker(modparks) と同じ値**でなければ
   * 復号に失敗し、ログイン中のユーザーが全員未ログイン扱いになる。
   * `wrangler secret put AUTH_SECRET --name modparks-api` で設定する。
   */
  AUTH_SECRET: string;
  /**
   * 本体 Worker(modparks) への Service Binding。
   * /api/v1/*、/api/v2/* のうち未移行のパスをそのまま本体へ渡す（routes/publicApi.ts）。
   */
  MAIN: Fetcher;
  /** modparks-auth への Service Binding。ログインのパスワード照合と TOTP 検証に使う */
  AUTH: Fetcher;
  /**
   * ChreeID への同期（パスワード変更・退会）。3 つ揃っていなければ同期しない（本体と同じ）。
   * `wrangler secret put AUTH_CHREEID_ISSUER --name modparks-api`（ID・SECRET も同様）
   */
  AUTH_CHREEID_ISSUER?: string;
  AUTH_CHREEID_ID?: string;
  AUTH_CHREEID_SECRET?: string;
  /**
   * id_token の署名鍵（ES256 秘密鍵 JWK）。メイン Worker と同じ値。
   * `wrangler secret put OAUTH_ID_TOKEN_KEY --name modparks-api`
   */
  OAUTH_ID_TOKEN_KEY?: string;
  /**
   * Auth.js のプロバイダ。メイン Worker と同じ値。
   * `wrangler secret put AUTH_GITHUB_ID --name modparks-api`（SECRET・GOOGLE・RESEND も同様）
   */
  AUTH_GITHUB_ID?: string;
  AUTH_GITHUB_SECRET?: string;
  AUTH_GOOGLE_ID?: string;
  AUTH_GOOGLE_SECRET?: string;
  AUTH_RESEND_KEY?: string;
  /** modparks-jar への Service Binding。アップロード後のファイル検査に使う */
  JAR: Fetcher;
  /**
   * 管理者通知（悪性ファイル検出など）の宛先。メイン Worker と同じ値。
   * `wrangler secret put DISCORD_WEBHOOK_URL --name modparks-api` で設定する。
   */
  DISCORD_WEBHOOK_URL?: string;
  /**
   * GitHub の公開リポジトリ読み取り用トークン。レート制限を緩めるため。メイン Worker と同じ値。
   * `wrangler secret put GITHUB_TOKEN --name modparks-api`
   */
  GITHUB_TOKEN?: string;
  /** 非公開リポジトリ用 GitHub App の ID。`wrangler secret put GITHUB_APP_ID --name modparks-api` */
  GITHUB_APP_ID?: string;
  /** GitHub App のインストール開始 URL に使う名前。未設定なら連携の案内を出さない */
  GITHUB_APP_SLUG?: string;
  /** 同 App の秘密鍵（PKCS#8）。`wrangler secret put GITHUB_APP_PRIVATE_KEY --name modparks-api` */
  GITHUB_APP_PRIVATE_KEY?: string;
  /**
   * CurseForge のダウンロード数取得用。無ければ CFWidget で代用する。メイン Worker と同じ値。
   * `wrangler secret put CURSEFORGE_FOR_STUDIOS_API_KEY --name modparks-api`
   */
  CURSEFORGE_FOR_STUDIOS_API_KEY?: string;
  /** レシピ CDN の公開 URL（メインと同じ値） */
  NEXT_PUBLIC_RECIPE_CDN_URL: string;
  /** "true" なら jar Worker から CDN の API へ直接上げる（メインと同じ値） */
  USE_RECIPE_CDN_API?: string;
  /**
   * ブラウザで抽出したレシピを CDN へ中継するときの認証。メイン Worker と同じ値。
   * `wrangler secret put RECIPE_CDN_SECRET --name modparks-api`
   */
  RECIPE_CDN_SECRET?: string;
  /** modparks-push への Service Binding。公開時の通知を Web Push で送る */
  PUSH?: Fetcher;
  VAPID_PUBLIC_KEY?: string;
  /** `wrangler secret put VAPID_PRIVATE_KEY --name modparks-api` */
  VAPID_PRIVATE_KEY?: string;
  /** `wrangler secret put VAPID_SUBJECT --name modparks-api` */
  VAPID_SUBJECT?: string;
  /**
   * /api/cron/* の手動実行に要る共有鍵。メイン Worker と同じ値。
   * `wrangler secret put CRON_SECRET --name modparks-api`
   */
  CRON_SECRET?: string;
  /**
   * 管理画面からメイン Worker のシークレットを操作するトークン（Workers Scripts の編集権限）。
   * `wrangler secret put CLOUDFLARE_API_TOKEN --name modparks-api`
   */
  CLOUDFLARE_API_TOKEN?: string;
  /**
   * GitHub App の Webhook 署名を検証するシークレット。署名付きの配信だけに使う。
   * `wrangler secret put GITHUB_WEBHOOK_SECRET --name modparks-api`
   */
  GITHUB_WEBHOOK_SECRET?: string;
  /**
   * 署名付き URL でブラウザから R2 へ直接アップロードさせる S3 互換のクレデンシャル。未設定なら Worker 経由の direct に回す。
   * `wrangler secret put R2_ACCESS_KEY_ID --name modparks-api`（R2_SECRET_ACCESS_KEY も同様）
   */
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  /** modparks_storage の bucket_name と一致させる */
  R2_BUCKET_NAME: string;
  /** シークレットを操作する対象の Worker 名（メインの modparks） */
  CLOUDFLARE_SCRIPT_NAME?: string;
  /** 管理画面の vars 変更を Pull Request にするリポジトリ（owner/repo） */
  GITHUB_CONFIG_REPO?: string;
  /**
   * contents:write と pull_requests:write を持つトークン。
   * `wrangler secret put GITHUB_CONFIG_TOKEN --name modparks-api`
   */
  GITHUB_CONFIG_TOKEN?: string;
  /** 利用量の実測値を取るアカウント。メイン Worker と同じ値 */
  CLOUDFLARE_ACCOUNT_ID?: string;
  /**
   * Account Analytics 読み取り専用のトークン。メイン Worker と同じ値。
   * `wrangler secret put CLOUDFLARE_ANALYTICS_TOKEN --name modparks-api`
   */
  CLOUDFLARE_ANALYTICS_TOKEN?: string;
  /**
   * バックアップのうち認証情報を含むテーブルの暗号鍵。メイン Worker と同じ値。
   * `wrangler secret put BACKUP_ENCRYPTION_KEY --name modparks-api`
   */
  BACKUP_ENCRYPTION_KEY?: string;
  /** Google Drive への退避先。使う場合はメイン Worker と同じ値を secret で入れる */
  GOOGLE_DRIVE_FOLDER_ID?: string;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  GOOGLE_OAUTH_REFRESH_TOKEN?: string;
  GOOGLE_SERVICE_ACCOUNT_EMAIL?: string;
  GOOGLE_PRIVATE_KEY?: string;
  /**
   * DDoS 防護の WAF ルール切り替えに使う。メイン Worker と同じ値を secret で入れる。
   * /api/download の集計から攻撃を検知したとき、こちらの isolate が WAF を有効にするため。
   */
  CF_WAF_API_TOKEN?: string;
  CF_ZONE_ID?: string;
  CF_RULESET_ID?: string;
  CF_WAF_RULE_ID?: string;
  /** "true" なら WAF の切り替えと通知を実際には行わない（検証用） */
  DRY_RUN?: string;
}
