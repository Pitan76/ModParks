import { eq } from "drizzle-orm";
import { users, passwordResetTokens } from "@modparks/core/db/schema";
import { SITE_URL } from "@modparks/core/config";
import { readAppSettings } from "@modparks/core/config/readSettings";
import { formatMailFrom } from "@modparks/core/config/appSettings";
import { hashPassword } from "@modparks/core/auth/authWorker";
import { syncChreeIdPassword } from "@modparks/core/chreeid/lifecycle";
import { sendResendMail } from "@modparks/core/mail/send";
import { type AccountDeps, BCRYPT_ROUNDS, PASSWORD_MIN_LENGTH, field } from "./deps";

/**
 * パスワードを忘れたときの再設定（メール送信と、トークンでの再設定）。戻り値は移設前の Server Action と同じ。
 */
type Result = { success: true } | { error: string };

const TOKEN_TTL_MS = 60 * 60 * 1000;

function resetMail(deps: AccountDeps, locale: string, link: string) {
  const text = (key: string) => deps.mailText(locale, `login.${key}`);
  return {
    subject: text("emailSubject"),
    html: `
        <div style="font-family: sans-serif; padding: 20px;">
          <h2>${text("emailSubject")}</h2>
          <p>${text("emailBody")}</p>
          <a href="${link}" style="display: inline-block; padding: 10px 20px; background-color: #007bff; color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
            ${text("resetPasswordBtn")}
          </a>
        </div>
      `,
  };
}

/**
 * 未登録のアドレスでも、送信に失敗しても success を返す。
 * 応答が変わると、そのアドレスが登録済みかどうかを調べられてしまうため。
 */
export async function requestPasswordReset(deps: AccountDeps, form: FormData): Promise<Result> {
  const email = field(form, "email");
  const locale = field(form, "locale") || "ja";

  if (!(await deps.allowAttempt("reset_password", 3, 15 * 60 * 1000))) return { error: "TOO_MANY_REQUESTS" };
  if (!email) return { error: "emailRequired" };

  const user = await deps.db.select({ id: users.id }).from(users).where(eq(users.email, email)).get();
  if (!user) return { success: true };

  const token = crypto.randomUUID() + crypto.randomUUID();
  await deps.db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, user.id)).run();
  await deps.db.insert(passwordResetTokens).values({ userId: user.id, token, expiresAt: new Date(Date.now() + TOKEN_TTL_MS) }).run();

  const from = formatMailFrom(await readAppSettings(deps.settingsKv));
  await sendResendMail(deps.resendKey, { from, to: email, ...resetMail(deps, locale, `${SITE_URL}/${locale}/reset-password?token=${token}`) });
  return { success: true };
}

export async function resetPasswordWithToken(deps: AccountDeps, form: FormData): Promise<Result> {
  const token = field(form, "token");
  const newPassword = field(form, "password");

  if (!token || !newPassword) return { error: "invalidData" };
  if (newPassword.length < PASSWORD_MIN_LENGTH) return { error: "passwordLength" };
  if (!(await deps.allowAttempt("reset_password_confirm", 5, 15 * 60 * 1000))) return { error: "TOO_MANY_REQUESTS" };

  const resetToken = await deps.db.select().from(passwordResetTokens).where(eq(passwordResetTokens.token, token)).get();
  if (!resetToken) return { error: "invalidToken" };
  if (resetToken.expiresAt.getTime() < Date.now()) return { error: "tokenExpired" };

  const passwordHash = await hashPassword(deps.auth, newPassword, BCRYPT_ROUNDS);
  await deps.db.update(users).set({ passwordHash }).where(eq(users.id, resetToken.userId)).run();
  await syncChreeIdPassword(deps.chreeId, resetToken.userId, passwordHash);
  await deps.db.delete(passwordResetTokens).where(eq(passwordResetTokens.id, resetToken.id)).run();
  return { success: true };
}
