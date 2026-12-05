import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import { checkRateLimit, readClientIp } from "@modparks/core/rate-limit";
import { chreeIdConfigFrom } from "@modparks/core/chreeid/client";
import type { AccountDeps } from "@modparks/core/auth/account/deps";
import { registerUser, sendRegistrationEmail } from "@modparks/core/auth/account/registration";
import { requestPasswordReset, resetPasswordWithToken } from "@modparks/core/auth/account/passwordReset";
import type { ApiWorkerEnv } from "../env";
import { authMailText } from "../authMailText";
import { respond } from "../appContext";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * サインイン前の利用者が使う、新規登録とパスワード再設定（/api/app/account/*）。以前は Server Action だった。
 * セッションを求めない代わりに、操作ごとに IP 単位の試行回数制限をかける。
 */
function accountDeps(c: Ctx): AccountDeps {
  const db = getDb(c.env.DB);
  const ip = readClientIp(c.req.raw.headers);
  return {
    db,
    settingsKv: c.env.SETTINGS_KV,
    auth: c.env.AUTH,
    chreeId: chreeIdConfigFrom(c.env),
    resendKey: c.env.AUTH_RESEND_KEY,
    mailText: authMailText,
    allowAttempt: async (action, limit, windowMs) => (await checkRateLimit(db, action, limit, windowMs, undefined, ip)).success,
  };
}

/** 入口なので、壊れた本文は 500 にせず空のフォームとして扱う */
const readForm = (c: Ctx) => c.req.formData().catch(() => new FormData());

type Handler = (deps: AccountDeps, form: FormData) => Promise<object>;

const handle = (fn: Handler) => async (c: Ctx) => respond(c, await fn(accountDeps(c), await readForm(c)));

const ROUTES: Record<string, Handler> = {
  "register/email": sendRegistrationEmail,
  register: registerUser,
  "password-reset/request": requestPasswordReset,
  "password-reset": resetPasswordWithToken,
};

/** 新規登録・パスワード再設定のルートを登録する */
export function registerAccountApi(app: Hono<Env>) {
  // 上に無いメソッドは 405（Next の挙動に合わせる）
  const methodNotAllowed = (c: Context) => c.body(null, 405);
  for (const [path, fn] of Object.entries(ROUTES)) {
    app.post(`/api/app/account/${path}`, handle(fn));
    app.all(`/api/app/account/${path}`, methodNotAllowed);
  }
}
