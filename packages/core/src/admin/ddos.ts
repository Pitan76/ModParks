import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { ddosAudit, ddosState, users, type DdosAudit } from "@modparks/core/db/schema";
import type { AdminContext } from "@modparks/core/admin/context";

/** 既定の防護継続時間(ms)。手動解除しなかった場合はこの時間で自動的に戻す */
const DEFAULT_PROTECTION_DURATION_MS = 600_000;

/** WAF の切り替え。実体は worker/ddos-waf.js で、呼び出し側が env を束ねて渡す */
export type WafToggle = (enable: boolean, topSlug: string) => Promise<{ success: boolean; error?: string }>;

/**
 * DDoS 防護の状態遷移を監査ログに記録する。
 * 記録の失敗で本来の遷移を巻き戻さないよう例外は握りつぶす。
 * performedBy を省略した場合はシステム（自動検知・Cron）による遷移として記録する。
 */
export async function recordDdosAudit(db: Database, action: DdosAudit["action"], state: string, detail?: Record<string, unknown>, performedBy?: string) {
  try {
    const actor = performedBy ? await db.select({ email: users.email }).from(users).where(eq(users.id, performedBy)).get() : undefined;
    await db.insert(ddosAudit).values({ action, state, detail: detail ?? null, performedBy: performedBy ?? null, performedByEmail: actor?.email ?? null }).run();
  } catch (e) {
    console.error("failed to record ddos audit:", e);
  }
}

/** DDoS防御の現在状態を返す。未初期化なら NORMAL の行を作ってから返す */
export async function getDdosStateRow({ db }: AdminContext) {
  const existing = await db.select().from(ddosState).where(eq(ddosState.stateKey, "global")).get();
  if (existing) return existing;

  await db.insert(ddosState).values({
    stateKey: "global",
    currentState: "NORMAL",
    attackDetectedAt: 0,
    underAttackEnabledAt: 0,
    scheduledDisableAt: 0,
    cooldownUntil: 0,
    updatedAt: Date.now(),
    protectionDuration: DEFAULT_PROTECTION_DURATION_MS,
    lastNormalAt: 0,
  }).run();
  return await db.select().from(ddosState).where(eq(ddosState.stateKey, "global")).get();
}

function nextDdosState(enable: boolean, now: number, durationMs: number) {
  if (!enable) return { currentState: "NORMAL" as const, scheduledDisableAt: 0, protectionDuration: DEFAULT_PROTECTION_DURATION_MS, updatedAt: now };
  return { currentState: "UNDER_ATTACK" as const, attackDetectedAt: now, underAttackEnabledAt: now, scheduledDisableAt: now + durationMs, protectionDuration: durationMs, updatedAt: now };
}

/** 管理者が手動で防護モードを切り替える。WAF更新に失敗した場合はDBを書き換えない */
export async function toggleManualUnderAttack({ db, adminId }: AdminContext, toggleWaf: WafToggle, enable: boolean, durationMinutes = 10) {
  const before = await db.select({ currentState: ddosState.currentState }).from(ddosState).where(eq(ddosState.stateKey, "global")).get();

  const apiRes = await toggleWaf(enable, "");
  if (!apiRes.success) return { error: `Cloudflare API error: ${apiRes.error}` };

  const durationMs = durationMinutes * 60 * 1000;
  await db.update(ddosState).set(nextDdosState(enable, Date.now(), durationMs)).where(eq(ddosState.stateKey, "global")).run();

  const detail = { previousState: before?.currentState ?? null, ...(enable ? { protectionDuration: durationMs } : {}) };
  await recordDdosAudit(db, enable ? "manual_activate" : "manual_deactivate", enable ? "UNDER_ATTACK" : "NORMAL", detail, adminId);
  return { success: true };
}
