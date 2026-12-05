import type * as users from "@modparks/core/admin/users";
import { sendAdminAction } from "@/lib/http/adminApi";

/** 管理画面のユーザー操作のブラウザ側。以前の Server Action と同じ名前・引数・戻り値 */
type Result<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;
const path = (userId: string, rest = "") => `/api/app/admin/users/${encodeURIComponent(userId)}${rest}`;

export const updateUserRole = (userId: string, role: "user" | "admin") =>
  sendAdminAction<Result<typeof users.updateUserRole>>(path(userId, "/role"), "PATCH", { role });

export const toggleUserSuspension = (userId: string) =>
  sendAdminAction<Result<typeof users.toggleUserSuspension>>(path(userId, "/suspension"), "POST");

export const grantPremium = (userId: string, days: number | null = null) =>
  sendAdminAction<Result<typeof users.grantPremium>>(path(userId, "/premium"), "POST", { days });

export const revokePremium = (userId: string) =>
  sendAdminAction<Result<typeof users.revokePremium>>(path(userId, "/premium"), "DELETE");

export const updateUsernameByAdmin = (userId: string, username: string) =>
  sendAdminAction<Result<typeof users.updateUsernameByAdmin>>(path(userId, "/username"), "PATCH", { username });

export const deleteUser = (userId: string) => sendAdminAction<Result<typeof users.deleteUser>>(path(userId), "DELETE");

export const hardDeleteUser = (userId: string) => sendAdminAction<Result<typeof users.hardDeleteUser>>(path(userId, "/hard"), "DELETE");

export const purgeDeletedUsers = () => sendAdminAction<Result<typeof users.purgeDeletedUsers>>("/api/app/admin/users/purge-deleted", "POST");
