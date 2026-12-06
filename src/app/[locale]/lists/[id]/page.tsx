import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getDatabase } from "@/lib/db";
import { loadListDetail, getCollectionVisibility } from "@modparks/core/pages/public/listDetail";
import ListDetailLive from "./ListDetailLive";
import ListDetailShell from "./ListDetailShell";
import { listedCollectionIds } from "@modparks/core/pages/public/staticPaths";

/** HTML の無いリストのページ用の空の画面を書き出すパス。Worker は未生成の /lists/* をここへ振り分ける */
const SHELL_ID = "_";

interface ListDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
}

/** 公開・限定公開のリストと、HTML の無いページ用の空の画面 */
export async function generateStaticParams() {
  const ids = await listedCollectionIds(await getDatabase());
  return [...ids, SHELL_ID].map((id) => ({ id }));
}

export default async function ListDetailPage({ params }: ListDetailPageProps) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (id === SHELL_ID) return <ListDetailShell />;

  const db = await getDatabase();
  // 閲覧者を渡さないので非公開リストは null になる。非公開は HTML に焼き込まず、所有者にだけブラウザが API から出す
  const data = await loadListDetail(db, id, undefined, locale);
  if (data) return <ListDetailLive data={data} locale={locale} />;
  if (await getCollectionVisibility(db, id) === "private") return <ListDetailShell />;
  notFound();
}
