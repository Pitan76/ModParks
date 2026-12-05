import type { AuthConfig } from "@auth/core";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { users, accounts, sessions, verificationTokens } from "@modparks/core/db/schema";
import { buildProviders } from "./providers";
import { onCreateUser, onJwt, onSignIn, toSession } from "./callbacks";
import type { AuthDeps } from "./deps";

/**
 * Auth.js の共通設定。secret・basePath など実行環境で決まるものは呼び出し側が足す。
 * Cookie 名と JWT の暗号化は Auth.js の既定のままにしてある。Next と modparks-api の
 * どちらで発行したセッションも、もう片方でそのまま読めるようにするため。
 */
export function buildAuthConfig(deps: AuthDeps): Omit<AuthConfig, "secret" | "basePath"> {
  return {
    adapter: DrizzleAdapter(deps.db, {
      // スキーマが列を足しているため、アダプタの既定の型とは一致しない
      usersTable: users as never,
      accountsTable: accounts as never,
      sessionsTable: sessions as never,
      verificationTokensTable: verificationTokens as never,
    }),
    providers: buildProviders(deps),
    events: { createUser: ({ user }) => onCreateUser(deps, user) },
    callbacks: {
      signIn: ({ user, account, profile }) => onSignIn(deps, user, account, profile),
      jwt: ({ token, user, trigger }) => onJwt(deps, token, user, trigger),
      session: ({ session, token }) => toSession(session, token),
    },
    pages: { signIn: "/ja/login" },
    session: { strategy: "jwt" },
  };
}
