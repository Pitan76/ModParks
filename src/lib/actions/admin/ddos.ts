import { getAdminDb } from "@/lib/auth-helpers";
import { getDdosStateRow } from "@modparks/core/admin/ddos";

/** 設定画面の初期表示用（サーバーコンポーネントから呼ぶ）。切り替えは lib/http/adminDdosApi.ts */
export async function getDdosStateAction() {
  const { db, userId } = await getAdminDb();
  return getDdosStateRow({ db, adminId: userId });
}
