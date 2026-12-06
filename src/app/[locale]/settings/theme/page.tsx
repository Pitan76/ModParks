import { getTranslations, setRequestLocale } from "next-intl/server";
import SettingsSection from "@/components/settings/SettingsSection";
import { ThemeTabLazy } from "@/components/settings/SectionsLazy";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Settings" });
  return { title: t("theme.title") };
}

export default async function ThemeSettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  // 静的書き出しでは要求ヘッダから言語を読めないため、URL の言語を明示する
  setRequestLocale((await params).locale);
  const t = await getTranslations("Settings");

  return (
    <SettingsSection title={t("theme.title")}>
      <ThemeTabLazy />
    </SettingsSection>
  );
}
