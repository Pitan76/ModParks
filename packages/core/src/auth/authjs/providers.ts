import GitHub from "@auth/core/providers/github";
import Google from "@auth/core/providers/google";
import Credentials from "@auth/core/providers/credentials";
import Resend from "@auth/core/providers/resend";
import type { Provider } from "@auth/core/providers";
import { DEFAULT_APP_SETTINGS, formatMailFrom } from "@modparks/core/config/appSettings";
import { readAppSettings } from "@modparks/core/config/readSettings";
import { authorizePasskey, authorizePassword } from "./credentials";
import type { AuthDeps } from "./deps";

/**
 * ChreeID（自前の OpenID Connect プロバイダ）。**設定が揃っているときだけ出す。**
 * 押しても何も起きないボタンを出さないため。エンドポイントは issuer の .well-known から引く。
 */
function chreeIdProviders(deps: AuthDeps): Provider[] {
  const config = deps.secrets.chreeId;
  if (!config) return [];

  return [{
    id: "chreeid",
    name: "ChreeID",
    type: "oidc",
    issuer: config.issuer,
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    // 同じメールの既存アカウントに寄せる。ChreeID 側で検証済みのアドレスしか渡ってこない
    allowDangerousEmailAccountLinking: true,
    profile(profile: { sub: string; name?: string; email?: string; picture?: string }) {
      const name = profile.name ?? profile.email ?? profile.sub;
      return { id: profile.sub, name, email: profile.email, image: profile.picture, displayName: name, avatarUrl: profile.picture, role: "user" };
    },
  }];
}

function mailBody(host: string, url: string) {
  return {
    subject: `Sign in to ${host}`,
    html: `<div style="font-family: sans-serif; padding: 20px;">
            <h2>Sign in to ${host}</h2>
            <p><a href="${url}" style="display: inline-block; padding: 10px 20px; background-color: #007bff; color: white; text-decoration: none; border-radius: 5px;">Sign in</a></p>
            <p style="color: #666; font-size: 12px;">If you did not request this email, you can safely ignore it.</p>
          </div>`,
    text: `Sign in to ${host}\n${url}\n\nIf you did not request this email, you can safely ignore it.\n`,
  };
}

function resendProvider(deps: AuthDeps) {
  return Resend({
    apiKey: deps.secrets.resendKey,
    from: DEFAULT_APP_SETTINGS.mailFromAddress,
    async sendVerificationRequest({ identifier: to, provider, url }) {
      const from = formatMailFrom(await readAppSettings(deps.settingsKv));
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${provider.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to, ...mailBody(new URL(url).host, url) }),
      });
      if (!res.ok) throw new Error("Resend error: " + JSON.stringify(await res.json()));
    },
  });
}

/**
 * scope はログインに必要な最小限のまま（既定の read:user user:email）。
 * 非公開リポジトリの読み取りは repo scope ではなく GitHub App の installation token で行う。
 */
function githubProvider(deps: AuthDeps) {
  return GitHub({
    clientId: deps.secrets.github.id,
    clientSecret: deps.secrets.github.secret,
    profile(profile) {
      const name = profile.name ?? profile.login;
      const id = profile.id.toString();
      return { id, name, email: profile.email, image: profile.avatar_url, username: profile.login, displayName: name, avatarUrl: profile.avatar_url, githubId: id, role: "user" };
    },
  });
}

function googleProvider(deps: AuthDeps) {
  return Google({
    clientId: deps.secrets.google.id,
    clientSecret: deps.secrets.google.secret,
    allowDangerousEmailAccountLinking: true,
    profile(profile) {
      const name = profile.name ?? profile.email;
      return { id: profile.sub, name, email: profile.email, image: profile.picture, displayName: name, avatarUrl: profile.picture, role: "user" };
    },
  });
}

/** 並び順はログイン画面のボタン順になるため、移設前と揃える */
export function buildProviders(deps: AuthDeps): Provider[] {
  return [
    ...chreeIdProviders(deps),
    resendProvider(deps),
    githubProvider(deps),
    googleProvider(deps),
    Credentials({
      name: "Email and Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        token: { label: "2FA Token", type: "text" },
      },
      authorize: (credentials) => authorizePassword(deps, credentials),
    }),
    Credentials({
      id: "passkey",
      name: "Passkey",
      credentials: { response: { label: "Passkey Response", type: "text" } },
      authorize: (credentials) => authorizePasskey(deps, credentials),
    }),
  ];
}
