"use client";

import AdminPageData from "@/components/admin/pages/AdminPageData";
import LogsClient from "@/components/admin/LogsClientLazy";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function LogsAdminView() {
  return <AdminPageData page="logs">{(d) => <LogsClient initialSettings={d.settings} initialBackups={d.backups} initialDdos={d.ddos} />}</AdminPageData>;
}
