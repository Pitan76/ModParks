import { eq, isNotNull } from "drizzle-orm";
import type { ChreeIdConfig } from "@modparks/core/chreeid/client";
import { deactivateChreeId } from "@modparks/core/chreeid/lifecycle";
import { recordModerationAudit } from "@modparks/core/services/moderationAudit";
import { AdminActionError } from "@modparks/core/admin/errors";
import { users, userProfiles, userSettings } from "@modparks/core/db/schema";
import { recordDeletion } from "@modparks/core/backup/tombstone";
import type { AdminContext } from "@modparks/core/admin/context";

/** 管理画面のユーザー操作。戻り値は移設前の Server Action と同じ */

/** プレミアム付与で受け付ける最大日数（約10年） */
const MAX_PREMIUM_DAYS = 3650;

/** ユーザーの権限を変更する。唯一の管理者が締め出されるのを防ぐため自己降格は拒否する */
export async function updateUserRole(admin: AdminContext, targetUserId: string, newRole: "user" | "admin") {
  const { db, adminId } = admin;

  if (targetUserId === adminId && newRole === "user") {
    throw new AdminActionError("Cannot demote yourself");
  }

  await db.update(users).set({ role: newRole }).where(eq(users.id, targetUserId));
  await recordModerationAudit(db, "role_change", targetUserId, adminId, { newRole });

  return { success: true };
}

/** ユーザーの凍結状態を反転する */
export async function toggleUserSuspension(admin: AdminContext, targetUserId: string) {
  const { db, adminId } = admin;

  if (targetUserId === adminId) throw new AdminActionError("Cannot suspend yourself");

  const user = await db.select().from(users).where(eq(users.id, targetUserId)).get();
  if (!user) throw new AdminActionError("User not found");

  const newSuspendedAt = user.suspendedAt ? null : new Date();

  await db.update(users).set({ suspendedAt: newSuspendedAt }).where(eq(users.id, targetUserId));
  await recordModerationAudit(db, newSuspendedAt ? "suspend_user" : "unsuspend_user", targetUserId, adminId);

  return { success: true, suspended: !!newSuspendedAt };
}

/**
 * プレミアムを手動で付与する。販売は未実施のため、付与経路は当面この管理操作のみ。
 * @param days 有効日数。未指定（null）なら無期限
 */
export async function grantPremium(admin: AdminContext, targetUserId: string, days: number | null = null) {
  const { db, adminId } = admin;

  if (days !== null && (!Number.isFinite(days) || days <= 0 || days > MAX_PREMIUM_DAYS)) {
    throw new AdminActionError("Invalid premium duration");
  }

  const user = await db.select({ id: users.id }).from(users).where(eq(users.id, targetUserId)).get();
  if (!user) throw new AdminActionError("User not found");

  const premiumUntil = days === null ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  await db.update(users)
    .set({ premiumTier: "premium", premiumUntil })
    .where(eq(users.id, targetUserId));

  await recordModerationAudit(db, "premium_grant", targetUserId, adminId, {
    days,
    until: premiumUntil?.toISOString() ?? null,
  });

  return { success: true, premiumUntil: premiumUntil ? premiumUntil.getTime() : null };
}

/** プレミアムを取り消す */
export async function revokePremium(admin: AdminContext, targetUserId: string) {
  const { db, adminId } = admin;

  await db.update(users)
    .set({ premiumTier: "free", premiumUntil: null })
    .where(eq(users.id, targetUserId));

  await recordModerationAudit(db, "premium_revoke", targetUserId, adminId);

  return { success: true };
}

/** 管理者がユーザーIDを変更する。プロフィール未作成のユーザーにはここで作成する */
export async function updateUsernameByAdmin(admin: AdminContext, targetUserId: string, newUsername: string) {
  const { db } = admin;

  if (!newUsername || !/^[a-zA-Z0-9_-]+$/.test(newUsername)) {
    throw new AdminActionError("Invalid username format. Use alphanumeric characters, hyphens, and underscores.");
  }

  const existing = await db.select().from(userProfiles).where(eq(userProfiles.username, newUsername)).get();
  if (existing && existing.userId !== targetUserId) {
    throw new AdminActionError("Username already taken by another user.");
  }

  const targetProfile = await db.select().from(userProfiles).where(eq(userProfiles.userId, targetUserId)).get();

  if (targetProfile) {
    await db.update(userProfiles).set({ username: newUsername }).where(eq(userProfiles.userId, targetUserId));
    return { success: true };
  }

  const user = await db.select().from(users).where(eq(users.id, targetUserId)).get();
  if (!user) throw new AdminActionError("User not found");

  await db.insert(userProfiles).values({
    userId: targetUserId,
    username: newUsername,
    displayName: user.name || "Unknown",
    avatarUrl: user.image,
  });

  const settings = await db.select().from(userSettings).where(eq(userSettings.userId, targetUserId)).get();
  if (!settings) await db.insert(userSettings).values({ userId: targetUserId });

  return { success: true };
}

/** 論理削除する。email / githubId / username は再利用できるよう退避名に置き換える */
export async function deleteUser(admin: AdminContext, chreeId: ChreeIdConfig | null, targetUserId: string) {
  const { db, adminId } = admin;

  if (targetUserId === adminId) throw new AdminActionError("Cannot delete yourself");

  const user = await db.select().from(users).where(eq(users.id, targetUserId)).get();
  if (!user) throw new AdminActionError("User not found");

  const timestamp = Date.now();

  await db.update(users).set({
    deletedAt: new Date(),
    email:    user.email ? `deleted_${timestamp}_${user.email}` : null,
    githubId: user.githubId ? `deleted_${timestamp}_${user.githubId}` : null,
  }).where(eq(users.id, targetUserId));
  await deactivateChreeId(chreeId, targetUserId);

  const profile = await db.select().from(userProfiles).where(eq(userProfiles.userId, targetUserId)).get();
  if (profile) {
    await db.update(userProfiles)
      .set({ username: `deleted_${timestamp}_${profile.username}` })
      .where(eq(userProfiles.userId, targetUserId));
  }

  return { success: true };
}

/** 論理削除済みのユーザーをまとめて物理削除する */
export async function purgeDeletedUsers(admin: AdminContext) {
  const { db } = admin;

  // 墓標を残すため、削除前に対象の id を控えておく
  const targets = await db
    .select({ id: users.id })
    .from(users)
    .where(isNotNull(users.deletedAt))
    .all();

  await db.delete(users).where(isNotNull(users.deletedAt));
  await recordDeletion(db, "users", targets.map((u: { id: string }) => u.id));

  return { success: true };
}

/** 指定ユーザーを物理削除する */
export async function hardDeleteUser(admin: AdminContext, targetUserId: string) {
  const { db, adminId } = admin;

  if (targetUserId === adminId) throw new AdminActionError("Cannot delete yourself");

  await db.delete(users).where(eq(users.id, targetUserId));
  await recordDeletion(db, "users", targetUserId);

  return { success: true };
}

/** 管理画面で入力されたユーザー ID またはユーザー名を、ユーザー ID にする。見つからなければ入力をそのまま返す */
export async function resolveUserRef(db: AdminContext["db"], ref: string): Promise<string> {
  const value = ref.trim().replace(/^@/, "");
  const byId = await db.select({ id: users.id }).from(users).where(eq(users.id, value)).get();
  if (byId) return byId.id;
  const byName = await db.select({ id: userProfiles.userId }).from(userProfiles).where(eq(userProfiles.username, value)).get();
  return byName?.id ?? value;
}
