"use client";

import { useEffect, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "@/lib/i18n/routing";
import PageLoading from "@/components/ui/PageLoading";

/**
 * ログイン必須の画面の入口。以前はサーバーのレイアウトで auth() を見て振り分けていたが、
 * ページを静的に書き出すため、ブラウザでセッションを確かめてからログイン画面へ戻す。
 * データ自体は API が本人確認をして返すので、ここは表示の振り分けだけを担う。
 */
export default function RequireLogin({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const router = useRouter();

  useEffect(() => {
    // ログイン後に同じ画面へ戻れるよう、今の URL を戻り先として渡す
    if (status === "unauthenticated") router.replace(`/login?callbackUrl=${encodeURIComponent(location.pathname + location.search)}`);
  }, [status, router]);

  if (status !== "authenticated") return <PageLoading />;
  return <>{children}</>;
}
