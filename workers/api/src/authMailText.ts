import { Auth as ja } from "../../../src/lang/ja_jp.json";
import { Auth as en } from "../../../src/lang/en_us.json";
import { defaultLocale, type AppLocale } from "@modparks/core/i18n/locales";
import { isLocale, lookup } from "./serverErrors";

/**
 * 登録確認・パスワード再設定メールの文言（lang/*.json の Auth 名前空間）。
 * serverErrors.ts と同じく枝だけを名前付きで取り込み、ワーカーに入る量を抑える。
 */
const MESSAGES: Record<AppLocale, unknown> = { ja, en };

/** 言語はフォームで申告されたもの（メールのリンク先の言語）。未知なら既定の言語 */
export function authMailText(locale: string, key: string): string {
  const tree = MESSAGES[isLocale(locale) ? locale : defaultLocale];
  return lookup(tree, key) ?? key;
}
