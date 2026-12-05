import type { TargetUserPatch } from "./statements";

/** 統合の判断に使う users の列 */
export type MergeUserRow = {
  role: "user" | "admin";
  email: string | null;
  emailVerified: Date | null;
  passwordHash: string | null;
  githubId: string | null;
  premiumTier: "free" | "premium";
  premiumUntil: Date | null;
};

/** 期限切れのプレミアムは持っていないものとして扱う */
const premiumEnd = (u: MergeUserRow, now: Date): number | null | undefined => {
  if (u.premiumTier !== "premium") return undefined;
  if (!u.premiumUntil) return null;
  return u.premiumUntil.getTime() > now.getTime() ? u.premiumUntil.getTime() : undefined;
};

/** 統合される側のプレミアムの方が長く有効なら引き継ぐ（null は無期限） */
function premiumPatch(source: MergeUserRow, target: MergeUserRow, now: Date): TargetUserPatch["premium"] {
  const s = premiumEnd(source, now);
  if (s === undefined) return undefined;
  const t = premiumEnd(target, now);
  if (t === null) return undefined;
  if (t !== undefined && s !== null && s <= t) return undefined;
  return { tier: "premium", until: s === null ? null : new Date(s) };
}

/**
 * 統合先の users 行に反映する値を決める。
 *
 * ログイン手段は統合先に無いものだけ補う。統合先のメールアドレスやパスワードを上書きすると、
 * 統合先の利用者が普段のログイン手段を失うため。
 * @param carryRole 管理者による統合のときだけ true。利用者自身の統合で権限が上がるのを防ぐ
 */
export function deriveTargetPatch(source: MergeUserRow, target: MergeUserRow, carryRole: boolean, now = new Date()): TargetUserPatch {
  const patch: TargetUserPatch = {};
  if (carryRole && source.role === "admin" && target.role !== "admin") patch.role = "admin";

  const premium = premiumPatch(source, target, now);
  if (premium) patch.premium = premium;

  if (!target.email && source.email) {
    patch.login = { email: source.email, emailVerified: source.emailVerified, passwordHash: source.passwordHash };
  }
  if (!target.githubId && source.githubId) patch.githubId = source.githubId;
  return patch;
}
