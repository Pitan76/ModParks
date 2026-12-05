import { sendAppAction } from "@/lib/http/appApi";

/** DDoS 防護の手動切り替えのブラウザ側。以前の Server Action と同じ名前・引数・戻り値 */
export const toggleManualUnderAttack = (enable: boolean, durationMinutes = 10) =>
  sendAppAction<{ success: true } | { error: string }>("/api/app/admin/ddos/under-attack", "POST", { enable, durationMinutes });
