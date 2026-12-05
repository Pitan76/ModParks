"use client";

import AdminPageData from "@/components/admin/pages/AdminPageData";
import { useLocale } from "next-intl";
import BackupClient from "@/components/admin/BackupClientLazy";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function BackupAdminView() {
  const locale = useLocale();
  return <AdminPageData page="backup">{(d) => <BackupClient initialBackups={d.backups} locale={locale} />}</AdminPageData>;
}
