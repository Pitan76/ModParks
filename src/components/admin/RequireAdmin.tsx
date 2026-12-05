"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "@/lib/i18n/routing";
import { useAppData } from "@/lib/http/useAppData";
import PageLoading from "@/components/ui/PageLoading";

/**
 * 管理画面の入口。以前はサーバーのレイアウトで振り分けていたが、ページを静的に書き出すため
 * ブラウザで /api/app/admin/gate に問い合わせる。管理者かどうかは API が DB で確かめる。
 * 未ログインはログインへ、管理者でなければトップへ、パスワード未設定ならその設定へ戻す（以前と同じ）。
 */
export default function RequireAdmin({ children }: { children: ReactNode }) {
  const gate = useAppData<{ passwordRequired: boolean }>("/api/app/admin/gate");
  const router = useRouter();
  const target = destination(gate);

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  if (gate.status !== "ready" || target) return <PageLoading />;
  return <>{children}</>;
}

function destination(gate: ReturnType<typeof useAppData<{ passwordRequired: boolean }>>): string | null {
  if (gate.status === "error") return gate.httpStatus === 401 ? "/login" : "/";
  if (gate.status === "ready" && gate.data.passwordRequired) return "/settings/account?error=admin_password_required";
  return null;
}
