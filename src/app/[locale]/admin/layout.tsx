import type { Metadata } from "next";
import { setRequestLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { pickAdminMessages } from "@/lib/i18n/clientMessages";
import Box from "@mui/material/Box";
import RequireAdmin from "@/components/admin/RequireAdmin";

/** 管理者専用画面なので検索結果に出さない */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** 管理者かどうかはブラウザで確かめる（ページを静的に書き出すため。判定自体は API が DB で行う） */
export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  // ルートレイアウトは Admin をサイドバー分しか配っていないため、ここで全量に差し替える。
  // 入れ子の Provider は messages を置換するので、共通分を含めた完成形を渡す
  const messages = await getMessages();

  return (
    <NextIntlClientProvider messages={pickAdminMessages(messages)}>
      <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, md: 4 }, overflow: "auto", height: "100%" }}>
        <RequireAdmin>{children}</RequireAdmin>
      </Box>
    </NextIntlClientProvider>
  );
}
