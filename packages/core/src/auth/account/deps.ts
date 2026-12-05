import type { Database } from "@modparks/core/db/client";
import type { ChreeIdConfig } from "@modparks/core/chreeid/client";

/**
 * 登録・パスワード再設定で使う依存。
 * mailText は Auth 名前空間の文言をメールの宛先言語で引く（例: "register.emailSubject"）。
 */
export type AccountDeps = {
  db: Database;
  settingsKv: KVNamespace;
  auth: Fetcher;
  chreeId: ChreeIdConfig | null;
  resendKey: string | undefined;
  mailText: (locale: string, key: string) => string;
  /** 同じ操作の試行回数を数え、上限を超えたら false */
  allowAttempt: (action: string, limit: number, windowMs: number) => Promise<boolean>;
};

/** フォームの文字列項目。未送信や文字列以外は空文字にそろえる */
export const field = (form: FormData, name: string): string => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

export const PASSWORD_MIN_LENGTH = 8;
/** Workers の CPU 上限に収めるため、ラウンド数を抑えている */
export const BCRYPT_ROUNDS = 8;
