import { and, eq } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { users, userProfiles, userSettings, verificationTokens } from "@modparks/core/db/schema";
import { SITE_URL } from "@modparks/core/config";
import { readAppSettings } from "@modparks/core/config/readSettings";
import { formatMailFrom } from "@modparks/core/config/appSettings";
import { isBlockedEmailDomain } from "@modparks/core/validations";
import { hashPassword } from "@modparks/core/auth/authWorker";
import { sendResendMail } from "@modparks/core/mail/send";
import { type AccountDeps, BCRYPT_ROUNDS, PASSWORD_MIN_LENGTH, field } from "./deps";

/**
 * メールアドレスでの新規登録（確認メールの送信と、リンクからの本登録）。戻り値は移設前の Server Action と同じ。
 */
type Result = { success: true } | { error: string };

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function registrationMail(deps: AccountDeps, locale: string, link: string) {
  const text = (key: string) => deps.mailText(locale, `register.${key}`);
  return {
    subject: text("emailSubject"),
    html: `<p>${text("emailIntro")}</p><p>${text("emailInstruction")}</p><p><a href="${link}">${link}</a></p><p>${text("emailExpiry")}</p>`,
  };
}

export async function sendRegistrationEmail(deps: AccountDeps, form: FormData): Promise<Result> {
  const email = field(form, "email");
  const locale = field(form, "locale") || "ja";

  const appSettings = await readAppSettings(deps.settingsKv);
  if (!appSettings.registrationEnabled) return { error: "registrationDisabled" };
  if (!(await deps.allowAttempt("register", 5, 15 * 60 * 1000))) return { error: "TOO_MANY_REQUESTS" };
  if (!email) return { error: "emailRequired" };
  if (isBlockedEmailDomain(email, appSettings.blockedEmailDomains)) return { error: "errorDisposableEmail" };

  // 登録済みでも成功を返す。違う応答を返すと、アドレスが登録済みかどうかを調べられてしまうため
  const existing = await deps.db.select({ id: users.id }).from(users).where(eq(users.email, email)).get();
  if (existing) return { success: true };

  const token = createId() + createId();
  const identifier = `register:${email}`;
  await deps.db.delete(verificationTokens).where(eq(verificationTokens.identifier, identifier)).run();
  await deps.db.insert(verificationTokens).values({ identifier, token, expires: new Date(Date.now() + TOKEN_TTL_MS) }).run();

  const link = `${SITE_URL}/${locale}/register/complete?token=${token}&email=${encodeURIComponent(email)}`;
  const sent = await sendResendMail(deps.resendKey, { from: formatMailFrom(appSettings), to: email, ...registrationMail(deps, locale, link) });
  return sent ? { success: true } : { error: "emailSendFailed" };
}

type Registration = { username: string; displayName: string; email: string; password: string; token: string };

/** 入力・トークン・重複を確かめる。問題がなければ null */
async function rejectRegistration(deps: AccountDeps, r: Registration): Promise<Result | null> {
  if (!r.username || !r.displayName || !r.email || !r.password || !r.token) return { error: "allFieldsRequired" };
  if (r.password.length < PASSWORD_MIN_LENGTH) return { error: "passwordLength" };

  const valid = await deps.db.select().from(verificationTokens)
    .where(and(eq(verificationTokens.identifier, `register:${r.email}`), eq(verificationTokens.token, r.token))).get();
  if (!valid || new Date(valid.expires) < new Date()) return { error: "invalidToken" };

  if (await deps.db.select({ id: users.id }).from(users).where(eq(users.email, r.email)).get()) return { error: "emailTaken" };
  if (await deps.db.select({ id: userProfiles.userId }).from(userProfiles).where(eq(userProfiles.username, r.username)).get()) return { error: "usernameTaken" };
  return null;
}

export async function registerUser(deps: AccountDeps, form: FormData): Promise<Result> {
  const r: Registration = {
    username: field(form, "username"), displayName: field(form, "displayName"),
    email: field(form, "email"), password: field(form, "password"), token: field(form, "token"),
  };

  const { registrationEnabled } = await readAppSettings(deps.settingsKv);
  if (!registrationEnabled) return { error: "registrationDisabled" };
  if (!(await deps.allowAttempt("register_complete", 10, 5 * 60 * 1000))) return { error: "TOO_MANY_REQUESTS" };

  const rejected = await rejectRegistration(deps, r);
  if (rejected) return rejected;

  const id = createId();
  const passwordHash = await hashPassword(deps.auth, r.password, BCRYPT_ROUNDS);
  await deps.db.insert(users).values({ id, name: r.displayName, email: r.email, emailVerified: new Date(), passwordHash, role: "user" }).run();
  await deps.db.insert(userProfiles).values({ userId: id, username: r.username, displayName: r.displayName }).run();
  await deps.db.insert(userSettings).values({ userId: id }).run();
  await deps.db.delete(verificationTokens).where(eq(verificationTokens.identifier, `register:${r.email}`)).run();
  return { success: true };
}
