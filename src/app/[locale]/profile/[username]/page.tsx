import { notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { SITE_URL } from "@modparks/core/config";
import { canonicalUrl, seoAlternates } from "@/lib/seo/canonical";
import { redirect } from "@/lib/i18n/routing";
import { getDatabase } from "@/lib/db";
import { profilePage } from "@modparks/core/pages/public/profilePage";
import { parseProfilePageQuery } from "@modparks/core/pages/public/profilePageQuery";
import { getProfileMeta } from "./profileMeta";
import ProfileDetailClient from "./ProfileDetailClient";
import { activeUsernames } from "@modparks/core/pages/public/staticPaths";

/** ビルド後に登録したユーザー用の空の画面を書き出すパス。Worker は未生成の /profile/* をここへ振り分ける */
const SHELL_USERNAME = "_";

interface PublicProfileProps {
  params: Promise<{ locale: string; username: string }>;
}

/** 退会していないユーザーと、ビルド後に登録したユーザー用の空の画面 */
export async function generateStaticParams() {
  const usernames = await activeUsernames(await getDatabase());
  return [...usernames, SHELL_USERNAME].map((username) => ({ username }));
}

export async function generateMetadata({ params }: PublicProfileProps) {
  const { locale, username } = await params;
  const user = await getProfileMeta(username);
  if (!user || user.deletedAt || user.suspendedAt || user.deactivatedAt) {
    return { title: "Not Found", robots: { index: false, follow: false } };
  }

  const title = `${user.displayName || user.username} (@${user.username})`;
  const tMeta = await getTranslations({ locale, namespace: "Metadata" });
  const description = user.bio || tMeta("profileDescription", { name: user.displayName || user.username });
  const imageUrl = user.avatarUrl || SITE_URL + "/icon.png";
  const image = { url: imageUrl, width: 256, height: 256 };

  return {
    title,
    description,
    openGraph: { title, description, type: "profile", url: canonicalUrl(`/profile/${user.username}`, locale), images: [image] },
    twitter: { card: "summary", title, description, images: [image] },
    alternates: seoAlternates(`/profile/${user.username}`, locale),
  };
}

export default async function PublicProfilePage({ params }: PublicProfileProps) {
  const { locale, username } = await params;
  setRequestLocale(locale);
  if (username === SHELL_USERNAME) return <ProfileDetailClient initial={null} />;

  // HTML は条件なしの一覧で作る。ページ送り・並び替えはブラウザが API から取り直す
  const result = await profilePage(await getDatabase(), username, locale, parseProfilePageQuery(new URLSearchParams()));
  if (result.status === "notFound") notFound();
  if (result.status === "redirect") redirect({ href: `/profile/${result.username}`, locale });
  return <ProfileDetailClient initial={result} />;
}
