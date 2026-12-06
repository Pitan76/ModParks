import type { Metadata } from "next";
import { Suspense } from "react";
import Container from "@mui/material/Container";
import { getMessages, setRequestLocale } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import ConsentView from "./ConsentView";

/** 認可フローの途中の画面なので検索結果には出さない */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** 全体のレイアウトは OAuth の文言を配らないため、この画面で必要な分だけ足す */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  // 静的書き出しでは要求ヘッダから言語を読めないため、URL の言語を明示する
  setRequestLocale((await params).locale);
  const messages = (await getMessages()) as Record<string, unknown>;
  return (
    <NextIntlClientProvider messages={{ OAuth: messages.OAuth, Common: messages.Common }}>
      <Container maxWidth="sm" sx={{ py: 8 }}>
        <Suspense>
          <ConsentView />
        </Suspense>
      </Container>
    </NextIntlClientProvider>
  );
}
