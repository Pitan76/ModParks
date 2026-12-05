import NextAuth from "next-auth";
import { buildAuthConfig } from "@modparks/core/auth/authjs/config";
import { nextAuthDeps } from "@/lib/auth/nextAuthDeps";

/**
 * 設定本体は core（modparks-api の /api/auth/* と共有）。
 * Cookie 名と暗号化は既定のままなので、どちらで発行したセッションも相互に読める。
 */
export const { handlers, auth, signIn, signOut } = NextAuth(async () => buildAuthConfig(await nextAuthDeps()));
