import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AccountSettingsView } from "@/components/settings/sections/SettingsSectionViews";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Settings" });
  return { title: t("account.title") };
}

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  // 静的書き出しでは要求ヘッダから言語を読めないため、URL の言語を明示する
  setRequestLocale((await params).locale);
  return (
    <Suspense>
      <AccountSettingsView />
    </Suspense>
  );
}
