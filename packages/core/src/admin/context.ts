import type { Database } from "@modparks/core/db/client";

/** 管理操作の実行者。呼び出し側で管理者であることを確かめてから渡す */
export type AdminContext = { db: Database; adminId: string };
