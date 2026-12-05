import { getTranslations } from "next-intl/server";
import { NotificationsSettingsView } from "@/components/settings/sections/SettingsSectionViews";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Settings" });
  return { title: t("notifications.title") };
}

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function Page() {
  return <NotificationsSettingsView />;
}
