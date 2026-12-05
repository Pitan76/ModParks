import { sendAppAction } from "@/lib/http/appApi";

/**
 * 管理操作の送信。断られた（422）ときは文言を例外にする。
 * 管理画面は Server Action の頃から例外の message を表示しているため、その形に合わせる。
 */
export async function sendAdminAction<T>(path: string, method: "POST" | "PATCH" | "DELETE", body?: object): Promise<T> {
  const res = await sendAppAction<T & { error?: string }>(path, method, body);
  if (res && typeof res === "object" && typeof res.error === "string") throw new Error(res.error);
  return res;
}
