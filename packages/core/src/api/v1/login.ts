import type { ApiContext } from "../context";
import { comparePassword, validateTotpToken } from "../../auth/authWorker";
import { checkRateLimit, readClientIp } from "../../rate-limit";

/** ログインはパスワード照合と TOTP をサイドカー(modparks-auth)で行うため、その Binding を受け取る */
export type LoginContext = ApiContext & { authWorker: Fetcher };

import { users, userProfiles, apiKeys } from "@modparks/core/db/schema";
import { eq, or } from "drizzle-orm";

const LOGIN_RATE_LIMIT = 10;
const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000;

/** ログインで発行する CLI 用 API キーの有効期限（90日） */
const API_KEY_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export async function post(ctx: LoginContext, request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown> | null;
    const identifier = typeof body?.identifier === "string" ? body.identifier : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const totpCode = typeof body?.totpCode === "string" ? body.totpCode : "";

    if (!identifier || !password) {
      return Response.json({ error: "Identifier and password are required." }, { status: 400 });
    }

    // identifier を含めてキーにすることで、共有IP環境で無関係な利用者を巻き込まない
    const limit = await checkRateLimit(ctx.db, "v1-auth-login", LOGIN_RATE_LIMIT, LOGIN_RATE_WINDOW_MS, identifier, readClientIp(request.headers));
    if (!limit.success) {
      return Response.json({ error: "Too many login attempts. Please try again later." }, { status: 429 });
    }

    const { db } = ctx;

    // email または username でユーザーを検索
    const userResult = await db
      .select({
        id: users.id,
        passwordHash: users.passwordHash,
        twoFactorEnabled: users.twoFactorEnabled,
        twoFactorSecret: users.twoFactorSecret,
      })
      .from(users)
      .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
      .where(or(eq(users.email, identifier), eq(userProfiles.username, identifier)))
      .limit(1);

    if (userResult.length === 0) {
      return Response.json({ error: "Invalid credentials." }, { status: 401 });
    }

    const user = userResult[0];

    if (!user.passwordHash) {
      return Response.json({ error: "Account does not have a password set." }, { status: 401 });
    }

    // パスワードの検証
    const isPasswordValid = await comparePassword(ctx.authWorker, password, user.passwordHash);
    if (!isPasswordValid) {
      return Response.json({ error: "Invalid credentials." }, { status: 401 });
    }

    // 2FAの検証
    if (user.twoFactorEnabled) {
      if (!totpCode) {
        return Response.json({ requires_2fa: true }, { status: 401 });
      }

      if (!user.twoFactorSecret) {
        return Response.json({ error: "2FA is enabled but secret is missing." }, { status: 500 });
      }

      const valid = await validateTotpToken(ctx.authWorker, user.twoFactorSecret, totpCode);
      if (!valid) {
        return Response.json({ error: "Invalid 2FA code." }, { status: 401 });
      }
    }

    // 認証成功 -> API キーの発行
    const newApiKey = `sk_mp_${crypto.randomUUID().replace(/-/g, "")}`;
    const keyName = `CLI Login - ${new Date().toISOString().split("T")[0]}`;

    const encoder = new TextEncoder();
    const data = encoder.encode(newApiKey);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashedKey = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

    // ログインの度に無期限キーが増え続けると、1本漏れただけで永久に使われる。
    // CLI の利用実態に合わせて有効期限を切り、失効したものは再ログインで取り直させる。
    const expiresAt = new Date(Date.now() + API_KEY_TTL_MS);

    await db.insert(apiKeys).values({
      key: hashedKey,
      name: keyName,
      userId: user.id,
      expiresAt,
    });

    return Response.json({ apiKey: newApiKey, expiresAt: expiresAt.toISOString() });
  } catch (error) {
    console.error("Login Error:", error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}