import { getAdminDb } from "@/lib/auth-helpers";
import { setRequestLocale } from "next-intl/server";
import { listBackups } from "@modparks/core/admin/backup";
import { getR2Bucket } from "@/lib/r2";
import BackupClient from "@/components/admin/BackupClientLazy";
import { redirect } from "@/lib/i18n/routing";

interface BackupPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminBackupPage({ params }: BackupPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  try {
    await getAdminDb();
  } catch (e) {
    redirect({ href: "/", locale: locale });
  }

  const initialBackups = await listBackups(await getR2Bucket());

  return <BackupClient initialBackups={initialBackups} locale={locale} />;
}
