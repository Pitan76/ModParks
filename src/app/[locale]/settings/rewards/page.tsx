import { getTranslations } from "next-intl/server";
import RewardsSettingsView from "@/components/settings/sections/RewardsSettingsView";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "CreatorReward" });
  return { title: t("title") };
}

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function Page() {
  return <RewardsSettingsView />;
}
