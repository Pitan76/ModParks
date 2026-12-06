"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "@/lib/i18n/routing";

/**
 * ゲスト専用の画面（ログイン・登録・パスワード再設定の依頼など）の入口。ログイン済みならプロジェクト一覧へ移す。
 * 以前はサーバーのレイアウトで auth() を見ていたが、ページを静的に書き出すためブラウザで確かめる。
 * 確認中もフォームは出したままにする（ゲストの大半を待たせないため）。
 * 開いた時点でログイン済みだった場合だけ移す。この画面でログインした直後は、画面側が戻り先（callbackUrl）へ移すため。
 */
export default function GuestOnly({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const router = useRouter();
  const firstResolved = useRef<string | null>(null);

  useEffect(() => {
    if (status === "loading" || firstResolved.current) return;
    firstResolved.current = status;
    if (status === "authenticated") router.replace("/projects");
  }, [status, router]);

  return <>{children}</>;
}
