import type { ApiContext, AuthedApiContext } from "@modparks/core/api/context";
import { getDatabase } from "@/lib/db";
import { getSettingsKV } from "@/lib/kv";
import { auth } from "@/lib/auth";
import { isAdminSession } from "@/lib/auth/roles";
import { userNotifyContext } from "@/lib/notifications/notify";

/** core の API ハンドラへ渡す資源を Next 側の環境から組み立てる */
export async function nextApiContext(): Promise<ApiContext> {
  const [db, kv] = await Promise.all([getDatabase(), getSettingsKV()]);

  return { db, kv };
}

/** ログインや通知を伴うハンドラ向け。セッションは Auth.js から読む */
export async function nextAuthedApiContext(): Promise<AuthedApiContext> {
  const base = await nextApiContext();

  return {
    ...base,
    readSession: async () => {
      const session = await auth();
      if (!session?.user?.id) return null;

      return { userId: session.user.id, isAdmin: isAdminSession(session) };
    },
    notify: () => userNotifyContext(base.db),
  };
}
