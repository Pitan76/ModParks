import { eq } from "drizzle-orm";
import type { Account, Profile, Session, User } from "@auth/core/types";
import type { JWT } from "@auth/core/jwt";
import { users, userProfiles, userSettings } from "@modparks/core/db/schema";
import { readAppSettings } from "@modparks/core/config/readSettings";
import { isBlockedEmailDomain } from "@modparks/core/validations";
import { isPremiumActive } from "@modparks/core/premium";
import { ensureChreeId } from "@modparks/core/chreeid/provision";
import { generateUniqueUsername } from "@modparks/core/auth/username";
import { linkConflictRedirect } from "./linkConflict";
import type { AuthDeps } from "./deps";

/** Auth.js のコールバックとイベント。セッションは JWT で、DB 上の最新状態を 5 分ごとに写す */

/** プロバイダが返す追加項目（profile() で足したもの） */
type ExtendedUser = User & { username?: string | null; displayName?: string | null; avatarUrl?: string | null; role?: string };

const DB_CHECK_TTL_MS = 5 * 60 * 1000;

export async function onCreateUser(deps: AuthDeps, user: User) {
  const { db } = deps;
  try {
    const username = await generateUniqueUsername(db, { email: user.email, name: user.name });
    await db.insert(userProfiles).values({ userId: user.id as string, username, displayName: user.name || "Unknown", avatarUrl: user.image }).run();
    await db.insert(userSettings).values({ userId: user.id as string }).run();
  } catch (e: unknown) {
    console.error("Failed to create profile/settings for new user:", e);
  }
}

/** GitHub でログインしたら、プロフィールの GitHub ユーザー名を最新にしておく */
async function syncGithubUsername(deps: AuthDeps, dbUser: { id: string; email: string | null }, login: string) {
  const username = await generateUniqueUsername(deps.db, { email: dbUser.email, name: login });
  await deps.db.insert(userProfiles).values({ userId: dbUser.id, username, githubUsername: login })
    .onConflictDoUpdate({ target: userProfiles.userId, set: { githubUsername: login } });
}

export async function onSignIn(deps: AuthDeps, user: User, account: Account | null | undefined, profile: Profile | undefined): Promise<boolean | string> {
  // メールアドレスの有無に関わらず起きるので、最初に見る
  const conflict = await linkConflictRedirect(deps, account);
  if (conflict) return conflict;

  if (!user?.email) return true;
  const settings = await readAppSettings(deps.settingsKv);
  if (isBlockedEmailDomain(user.email, settings.blockedEmailDomains)) return false;

  const { db } = deps;
  const dbUser = await db.select().from(users).where(eq(users.email, user.email)).get();
  if (account?.provider === "resend" && !dbUser) return "/ja/register";
  if (!dbUser) return true;
  if (dbUser.deletedAt || dbUser.suspendedAt) return false;

  // 在籍加点の休眠判定に使う。ログイン経路を問わずここを通るため一箇所で足りる。停止中の解除も同時に行う
  await db.update(users).set({ lastLoginAt: new Date(), ...(dbUser.deactivatedAt ? { deactivatedAt: null } : {}) }).where(eq(users.id, dbUser.id)).run();

  // ModParks のアカウントは残したまま、裏で ChreeID を用意しておく。ログインは待たせない
  deps.defer(() => ensureChreeId(deps.secrets.chreeId, db, dbUser.id));

  if (account?.provider === "github" && typeof profile?.login === "string") await syncGithubUsername(deps, dbUser, profile.login);
  return true;
}

function loadTokenState(deps: AuthDeps, userId: string) {
  return deps.db.select({
    role: users.role,
    premiumTier: users.premiumTier,
    premiumUntil: users.premiumUntil,
    deletedAt: users.deletedAt,
    deactivatedAt: users.deactivatedAt,
    suspendedAt: users.suspendedAt,
    avatarUrl: userProfiles.avatarUrl,
    displayName: userProfiles.displayName,
    username: userProfiles.username,
    locale: userSettings.locale,
    custom: userSettings.custom,
  }).from(users)
    .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
    .leftJoin(userSettings, eq(users.id, userSettings.userId))
    .where(eq(users.id, userId)).get();
}

type TokenState = NonNullable<Awaited<ReturnType<typeof loadTokenState>>>;

function parseCustom(custom: unknown): { onboardingCompleted?: boolean } {
  if (typeof custom !== "string") return (custom as { onboardingCompleted?: boolean }) ?? {};
  try { return JSON.parse(custom); } catch { return {}; }
}

function applyState(token: JWT, row: TokenState) {
  token.role = row.role;
  token.isPremium = isPremiumActive(row);
  token.isDeleted = !!row.deletedAt;
  token.isDeactivated = !!row.deactivatedAt;
  token.isSuspended = !!row.suspendedAt;
  token.avatarUrl = row.avatarUrl ?? null;
  token.displayName = row.displayName ?? null;
  token.username = row.username ?? null;
  token.locale = row.locale ?? null;
  token.onboardingCompleted = !!parseCustom(row.custom)?.onboardingCompleted;
}

/** DB を見直すのは TTL ごとと、クライアントが update() したときだけ。毎回だと D1 が律速になる */
async function refreshToken(deps: AuthDeps, token: JWT, now: number) {
  try {
    const row = await loadTokenState(deps, token.id as string);
    if (row) applyState(token, row);
    token.lastDbCheck = now;
  } catch (e: unknown) {
    console.error("Failed to refresh user data in jwt callback", e);
  }
}

export async function onJwt(deps: AuthDeps, token: JWT, user: User | undefined, trigger: string | undefined): Promise<JWT> {
  if (user) {
    const u = user as ExtendedUser;
    token.id = u.id;
    token.username = u.username ?? null;
    token.displayName = u.displayName ?? null;
    token.avatarUrl = u.avatarUrl ?? u.image ?? null;
    token.role = u.role ?? "user";
  }
  if (trigger === "update") token.lastDbCheck = 0;

  const now = Date.now();
  const last = token.lastDbCheck as number | undefined;
  if (token.id && (!last || now - last > DB_CHECK_TTL_MS)) await refreshToken(deps, token, now);
  return token;
}

/** 削除・停止・凍結されたユーザーには user を返さず、未ログインとして扱わせる */
export function toSession(session: Session, token: JWT): Session {
  if (!session.user) return session;
  if (token.isDeleted || token.isDeactivated || token.isSuspended) return { ...session, user: undefined } as unknown as Session;

  const user = session.user as unknown as Record<string, unknown>;
  user.id = token.sub ?? token.id;
  user.username = token.username ?? null;
  user.displayName = token.displayName ?? null;
  user.name = token.displayName ?? token.username ?? token.name ?? null;
  user.avatarUrl = token.avatarUrl ?? null;
  user.role = token.role ?? "user";
  user.isPremium = !!token.isPremium;
  user.locale = token.locale ?? null;
  user.onboardingCompleted = !!token.onboardingCompleted;
  return session;
}
