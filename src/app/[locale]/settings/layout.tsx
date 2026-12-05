import type { Metadata } from "next";
import Container from "@mui/material/Container";
import { setRequestLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { pickSettingsMessages } from "@/lib/i18n/clientMessages";
import RequireLogin from "@/components/auth/RequireLogin";

/** ログイン必須の画面なので検索結果に出さない */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * 設定画面の共通レイアウト。
 * セクションの切り替えは左のサイドバー（SettingsSidebar）が担うため、ここでは認証と枠だけを持つ。
 * 認証はブラウザで確かめる（ページを静的に書き出すため）。
 */
export default async function SettingsLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  // ルートレイアウトは Settings をサイドバーの見出し分しか配っていないため、ここで全量に差し替える
  const messages = await getMessages();

  return (
    <NextIntlClientProvider messages={pickSettingsMessages(messages)}>
      <Container maxWidth="md" sx={{ py: { xs: 3, md: 6 }, px: { xs: 2, sm: 3 } }}>
        <RequireLogin>{children}</RequireLogin>
      </Container>
    </NextIntlClientProvider>
  );
}
