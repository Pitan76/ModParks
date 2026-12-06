import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import NewIdeaView from "./NewIdeaView";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Idea" });
  return { title: t("postIdeaTitle") };
}

export default function Page() {
  return (
    <Suspense>
      <NewIdeaView />
    </Suspense>
  );
}
