import { Export as ja } from "../../../src/lang/ja_jp.json";
import { Export as en } from "../../../src/lang/en_us.json";
import { defaultLocale, type AppLocale } from "@modparks/core/i18n/locales";
import { isLocale, lookup } from "./serverErrors";

/**
 * アカウントデータのエクスポートの文言（lang/*.json の Export 名前空間）。
 * serverErrors.ts と同じく枝だけを名前付きで取り込み、ワーカーに入る量を抑える。
 */
const MESSAGES: Record<AppLocale, unknown> = { ja, en };

/** 本人の言語設定に合わせた翻訳関数と、その言語を返す。未知なら既定の言語 */
export function exportTextFor(locale: string): { locale: AppLocale; t: (key: string) => string } {
  const resolved = isLocale(locale) ? locale : defaultLocale;
  return { locale: resolved, t: (key) => lookup(MESSAGES[resolved], key) ?? key };
}
