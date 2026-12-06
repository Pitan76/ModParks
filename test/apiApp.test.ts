import { describe, expect, it } from "vitest";
import { app } from "../workers/api/src/index";
import type { ApiWorkerEnv } from "../workers/api/src/env";

/**
 * modparks-api をそのまま叩く結合テスト。
 *
 * ここで確かめるのは DB に触れる前に決まる振る舞い（CSRF・未ログイン・
 * ルーティング）だけ。env の DB は触られないことを前提にした空のもの。
 */
const ORIGIN = "https://modparks.pitan76.net";
/** 本体への転送を記録する Service Binding の代役 */
const forwarded: string[] = [];
const env = {
  NEXT_PUBLIC_APP_URL: ORIGIN,
  AUTH_SECRET: "test-secret-at-least-32-characters-long!!",
  MAIN: { fetch: async (req: Request) => { forwarded.push(`${req.method} ${new URL(req.url).pathname}`); return new Response("main", { status: 299 }); } },
} as unknown as ApiWorkerEnv;

function call(method: string, path: string, headers: Record<string, string> = {}) {
  return app.request(`${ORIGIN}${path}`, { method, headers }, env);
}

describe("PATCH /api/app/projects/:id", () => {
  it("他サイトからの要求は 403（CSRF）", async () => {
    const res = await call("PATCH", "/api/app/projects/p1", { origin: "https://evil.example" });

    expect(res.status).toBe(403);
  });

  it("Content-Type が JSON でも他サイトからなら 403", async () => {
    const res = await call("PATCH", "/api/app/projects/p1", {
      origin: "https://evil.example",
      "content-type": "application/json",
    });

    expect(res.status).toBe(403);
  });

  it("自サイトからでもセッションが無ければ 401", async () => {
    const res = await call("PATCH", "/api/app/projects/p1", { origin: ORIGIN });

    expect(res.status).toBe(401);
  });

  it("壊れたセッション Cookie でも 401（500 にしない）", async () => {
    const res = await call("PATCH", "/api/app/projects/p1", {
      origin: ORIGIN,
      cookie: "__Secure-authjs.session-token=garbage",
    });

    expect(res.status).toBe(401);
  });
});

describe("ルーティング", () => {
  it("実装のあるパスへの許可外メソッドは 405・空ボディ（Next と同じ）", async () => {
    const res = await call("GET", "/api/app/projects/p1");

    expect(res.status).toBe(405);
    expect(await res.text()).toBe("");
  });

  it("/api/app/ 配下の存在しないパスは 404（この Worker の専有なので未実装ではない）", async () => {
    expect((await call("GET", "/api/app/nope")).status).toBe(404);
  });

  it("実装の無い公開 API のパスは本体へ転送し、本体の応答をそのまま返す", async () => {
    const res = await call("POST", "/api/v1/nope");

    expect(res.status).toBe(299);
    expect(forwarded).toContain("POST /api/v1/nope");
  });

  it("公開 API 以外でルートパターンが拾った実装外のパスは 501（設定のずれを明示する）", async () => {
    expect((await call("GET", "/api/cron-typo")).status).toBe(501);
  });

  it("/api/v2/projects への許可外メソッドは 405", async () => {
    expect((await call("POST", "/api/v2/projects")).status).toBe(405);
  });
});

describe("設定漏れ", () => {
  it("AUTH_SECRET が無ければ 500 ではなく 503 と原因を返す", async () => {
    const noSecret = { NEXT_PUBLIC_APP_URL: ORIGIN } as unknown as ApiWorkerEnv;
    const res = await app.request(`${ORIGIN}/api/app/projects/p1`, { method: "PATCH", headers: { origin: ORIGIN } }, noSecret);

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "AUTH_SECRET is not configured on modparks-api" });
  });
});

describe("GET /api/app/public/projects/:slug", () => {
  it("対応外のロケールは DB に触れる前に 400", async () => {
    const res = await call("GET", "/api/app/public/projects/sample-mod?locale=xx");
    expect(res.status).toBe(400);
  });

  it("GET 以外は 405", async () => {
    const res = await call("POST", "/api/app/public/projects/sample-mod?locale=ja", { origin: ORIGIN });
    expect(res.status).toBe(405);
  });
});

describe("GET /api/app/public/ideas/:id", () => {
  it("対応外のロケールは DB に触れる前に 400", async () => {
    const res = await call("GET", "/api/app/public/ideas/sample-idea?locale=xx");
    expect(res.status).toBe(400);
  });
});

describe("GET /api/app/public/lists/:id", () => {
  it("対応外のロケールは DB に触れる前に 400", async () => {
    const res = await call("GET", "/api/app/public/lists/sample-list?locale=xx");
    expect(res.status).toBe(400);
  });
});

describe("GET /api/app/public/profiles/:username", () => {
  it("対応外のロケールは DB に触れる前に 400", async () => {
    const res = await call("GET", "/api/app/public/profiles/sample-user?locale=xx");
    expect(res.status).toBe(400);
  });
});

describe("GET /api/app/public/versions/:id", () => {
  it("対応外のロケールは DB に触れる前に 400", async () => {
    const res = await call("GET", "/api/app/public/versions/v1?locale=xx&slug=sample-mod");
    expect(res.status).toBe(400);
  });
});

describe("/feed.xml と /api/r2/*", () => {
  it("GET 以外は 405", async () => {
    expect((await call("POST", "/feed.xml", { origin: ORIGIN })).status).toBe(405);
  });

  it("アップロード対象外のプレフィックスは R2 に触れる前に 403", async () => {
    expect((await call("GET", "/api/r2/private/secret.txt")).status).toBe(403);
  });
});

describe("GET /api/app/session", () => {
  it("セッションが無ければ 401", async () => {
    expect((await call("GET", "/api/app/session")).status).toBe(401);
  });
});

describe("GET /api/app/collections", () => {
  it("セッションが無ければ 401。userId を渡しても他人の一覧は返さない", async () => {
    const res = await call("GET", "/api/app/collections?userId=victim&viewerId=victim");

    expect(res.status).toBe(401);
  });
});

describe("コレクションの Server Action", () => {
  it("非公開コレクションを読める関数が 'use server' から export されていない", async () => {
    // import すると next-auth 経由で Next の実行環境が要るので、ソースを静的に読む
    const { readdirSync, readFileSync } = await import("node:fs");
    const dir = new URL("../src/lib/actions/", import.meta.url);
    const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".ts"));

    for (const file of files) {
      const src = readFileSync(new URL(file, dir), "utf8");
      if (!src.includes('"use server"')) continue;
      for (const name of ["getUserCollections", "getUserCollectionsWithProjectStatus", "getCollectionById"]) {
        // 「(」まで含めて探す。getUserCollections が getUserCollectionsWithProjectStatus の
        // 先頭一致で引っかからないように
        expect(src, file).not.toContain(`function ${name}(`);
      }
    }
  });
});

describe("バックアップの読み出し", () => {
  it("中身を返す loadBackupFromR2 を 'use server' のファイルから export していない", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const dir = new URL("../src/lib/actions/", import.meta.url);
    const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".ts"));

    // "use server" のファイルにあると、外部から任意の key で呼んでバックアップの中身を読めてしまう
    for (const file of files) {
      const src = readFileSync(new URL(file, dir), "utf8");
      if (!src.includes('"use server"')) continue;
      expect(src, file).not.toMatch(/export (const|async function) loadBackupFromR2/);
    }
  });
});


describe("idea の /api/app ルート", () => {
  const mutations: [string, string][] = [
    ["POST", "/api/app/ideas"],
    ["PATCH", "/api/app/ideas/i1"],
    ["DELETE", "/api/app/ideas/i1"],
    ["PATCH", "/api/app/ideas/i1/status"],
    ["PATCH", "/api/app/idea-comments/c1"],
    ["DELETE", "/api/app/idea-comments/c1"],
    ["POST", "/api/app/posts/p1/favorite"],
  ];

  it.each(mutations)("%s %s は他サイトからだと 403（CSRF）", async (method, path) => {
    expect((await call(method, path, { origin: "https://evil.example" })).status).toBe(403);
  });

  it.each(mutations)("%s %s はセッションが無ければ 401", async (method, path) => {
    expect((await call(method, path, { origin: ORIGIN })).status).toBe(401);
  });

  it.each([
    ["GET", "/api/app/ideas"],
    ["GET", "/api/app/ideas/i1"],
    ["GET", "/api/app/idea-comments/c1"],
    ["GET", "/api/app/posts/p1/favorite"],
  ])("%s %s は許可外メソッドなので 405", async (method, path) => {
    expect((await call(method, path)).status).toBe(405);
  });
});

describe("公開 API のルーティング", () => {
  it("/api/v1/projects/import は :slug ではなくインポートとして扱う（未ログインなら 401）", async () => {
    const res = await call("GET", "/api/v1/projects/import?url=https://modrinth.com/mod/demo");

    expect(res.status).toBe(401);
  });
});

describe("バージョン登録の公開 API", () => {
  it.each(["v1", "v2"])("POST /api/%s/projects/:slug/versions は API キーが無ければ 401（本体へ回さない）", async (version) => {
    const res = await call("POST", `/api/${version}/projects/demo/versions`);

    expect(res.status).toBe(401);
    expect(forwarded).not.toContain(`POST /api/${version}/projects/demo/versions`);
  });
});

describe("閲覧者本人の /api/app ルート", () => {
  const mutations: [string, string][] = [
    ["POST", "/api/app/notifications/read"],
    ["POST", "/api/app/notifications/read-all"],
    ["PATCH", "/api/app/notification-prefs"],
    ["POST", "/api/app/projects/p1/subscription"],
    ["POST", "/api/app/users/u1/subscription"],
    ["POST", "/api/app/pins/toggle"],
    ["PATCH", "/api/app/profile/show-ideas"],
    ["POST", "/api/app/reports"],
    ["POST", "/api/app/collections"],
    ["PATCH", "/api/app/collections/c1"],
    ["DELETE", "/api/app/collections/c1"],
    ["POST", "/api/app/collections/c1/items/toggle"],
    ["POST", "/api/app/collections/c1/items"],
  ];

  it.each(mutations)("%s %s は他サイトからだと 403（CSRF）", async (method, path) => {
    expect((await call(method, path, { origin: "https://evil.example" })).status).toBe(403);
  });

  it.each(mutations)("%s %s はセッションが無ければ 401", async (method, path) => {
    expect((await call(method, path, { origin: ORIGIN })).status).toBe(401);
  });

  it("GET /api/app/pins はセッションが無ければ 401", async () => {
    expect((await call("GET", "/api/app/pins")).status).toBe(401);
  });

  it("GET /api/app/collections は 405 の受け皿に食われない（401 になる）", async () => {
    expect((await call("GET", "/api/app/collections")).status).toBe(401);
  });

  it.each([
    ["GET", "/api/app/reports"],
    ["GET", "/api/app/collections/c1"],
    ["DELETE", "/api/app/pins"],
  ])("%s %s は許可外メソッドなので 405", async (method, path) => {
    expect((await call(method, path, { origin: ORIGIN })).status).toBe(405);
  });
});

describe("設定画面の /api/app ルート", () => {
  const mutations: [string, string][] = [
    ["PATCH", "/api/app/settings/profile"],
    ["PATCH", "/api/app/settings/locale"],
    ["PATCH", "/api/app/settings/avatar"],
    ["PATCH", "/api/app/settings/github-visibility"],
    ["PATCH", "/api/app/settings/posting"],
    ["PATCH", "/api/app/settings/integrations"],
    ["POST", "/api/app/settings/onboarding-complete"],
    ["POST", "/api/app/api-keys"],
    ["DELETE", "/api/app/api-keys/k1"],
    ["DELETE", "/api/app/oauth-accounts/github"],
    ["PATCH", "/api/app/profile"],
  ];

  it.each(mutations)("%s %s は他サイトからだと 403（CSRF）", async (method, path) => {
    expect((await call(method, path, { origin: "https://evil.example" })).status).toBe(403);
  });

  it.each(mutations)("%s %s はセッションが無ければ 401", async (method, path) => {
    expect((await call(method, path, { origin: ORIGIN })).status).toBe(401);
  });

  it("フォロー一覧は type が不正なら DB に触れず 400", async () => {
    expect((await call("GET", "/api/app/users/alice/follows?type=everyone")).status).toBe(400);
  });

  it("GET /api/app/api-keys は許可外メソッドなので 405", async () => {
    expect((await call("GET", "/api/app/api-keys")).status).toBe(405);
  });
});

describe("本人確認を伴う設定とパスキーの /api/app ルート", () => {
  const mutations: [string, string][] = [
    ["PATCH", "/api/app/security/username"],
    ["PATCH", "/api/app/security/email"],
    ["PATCH", "/api/app/security/password"],
    ["POST", "/api/app/security/delete-account"],
    ["POST", "/api/app/security/deactivate"],
    ["POST", "/api/app/security/totp"],
    ["POST", "/api/app/security/totp/enable"],
    ["POST", "/api/app/security/totp/disable"],
    ["POST", "/api/app/passkeys"],
    ["POST", "/api/app/passkeys/registration-options"],
    ["PATCH", "/api/app/passkeys/cred1"],
    ["DELETE", "/api/app/passkeys/cred1"],
  ];

  it.each(mutations)("%s %s は他サイトからだと 403（CSRF）", async (method, path) => {
    expect((await call(method, path, { origin: "https://evil.example" })).status).toBe(403);
  });

  it.each(mutations)("%s %s はセッションが無ければ 401", async (method, path) => {
    expect((await call(method, path, { origin: ORIGIN })).status).toBe(401);
  });

  it("GET /api/app/passkeys はセッションが無ければ 401", async () => {
    expect((await call("GET", "/api/app/passkeys")).status).toBe(401);
  });

  it("GET /api/app/security/password は許可外メソッドなので 405", async () => {
    expect((await call("GET", "/api/app/security/password")).status).toBe(405);
  });
});

describe("アカウントまわりの個別機能の /api/app ルート", () => {
  const mutations: [string, string][] = [
    ["POST", "/api/app/trusted-devices/current"],
    ["DELETE", "/api/app/trusted-devices"],
    ["DELETE", "/api/app/trusted-devices/d1"],
    ["POST", "/api/app/oauth-apps"],
    ["PATCH", "/api/app/oauth-apps/a1"],
    ["DELETE", "/api/app/oauth-apps/a1"],
    ["POST", "/api/app/oauth-apps/a1/secret"],
    ["DELETE", "/api/app/oauth-connections/a1"],
    ["PATCH", "/api/app/settings/creator-reward"],
    ["POST", "/api/app/curseforge-verification"],
    ["POST", "/api/app/curseforge-verification/confirm"],
    ["POST", "/api/app/chreeid/claim"],
    ["POST", "/api/app/versions/v1/scan-appeal"],
  ];

  it.each(mutations)("%s %s は他サイトからだと 403（CSRF）", async (method, path) => {
    expect((await call(method, path, { origin: "https://evil.example" })).status).toBe(403);
  });

  it.each(mutations)("%s %s はセッションが無ければ 401", async (method, path) => {
    expect((await call(method, path, { origin: ORIGIN })).status).toBe(401);
  });

  it("GET /api/app/trusted-devices は 405 の受け皿に食われない（401 になる）", async () => {
    expect((await call("GET", "/api/app/trusted-devices")).status).toBe(401);
  });
});

describe("プロジェクトの一括操作の /api/app ルート", () => {
  const paths = ["status", "delete", "settings", "mc-versions"].map((p) => `/api/app/projects/batch/${p}`);

  it.each(paths)("POST %s は他サイトからだと 403（CSRF）", async (path) => {
    expect((await call("POST", path, { origin: "https://evil.example" })).status).toBe(403);
  });

  it.each(paths)("POST %s はセッションが無ければ 401", async (path) => {
    expect((await call("POST", path, { origin: ORIGIN })).status).toBe(401);
  });

  it("GET /api/app/projects/batch/status は許可外メソッドなので 405", async () => {
    expect((await call("GET", "/api/app/projects/batch/status")).status).toBe(405);
  });
});

describe("アイデアの一括操作の /api/app ルート", () => {
  const paths = ["status", "resolution", "delete", "metadata"].map((p) => `/api/app/ideas/batch/${p}`);

  it.each(paths)("POST %s は他サイトからだと 403（CSRF）", async (path) => {
    expect((await call("POST", path, { origin: "https://evil.example" })).status).toBe(403);
  });

  it.each(paths)("POST %s はセッションが無ければ 401", async (path) => {
    expect((await call("POST", path, { origin: ORIGIN })).status).toBe(401);
  });

  it("GET /api/app/ideas/batch/delete は許可外メソッドなので 405", async () => {
    expect((await call("GET", "/api/app/ideas/batch/delete")).status).toBe(405);
  });
});

describe("新規登録・パスワード再設定の /api/app ルート", () => {
  const paths = ["register/email", "register", "password-reset/request", "password-reset"].map((p) => `/api/app/account/${p}`);

  it.each(paths)("POST %s は他サイトからだと 403（CSRF）", async (path) => {
    expect((await call("POST", path, { origin: "https://evil.example" })).status).toBe(403);
  });

  it("GET /api/app/account/register は許可外メソッドなので 405", async () => {
    expect((await call("GET", "/api/app/account/register")).status).toBe(405);
  });
});

describe("設定画面の表示データの /api/app ルート", () => {
  it("GET /api/app/settings/sections/profile はセッションが無ければ 401", async () => {
    expect((await call("GET", "/api/app/settings/sections/profile")).status).toBe(401);
  });

  it("未知のセクションは 404（任意の関数名を呼ばせない）", async () => {
    expect((await call("GET", "/api/app/settings/sections/constructor")).status).toBe(404);
  });
});

describe("管理画面の表示データの /api/app ルート", () => {
  it.each(["/api/app/admin/gate", "/api/app/admin/pages/projects"])("GET %s はセッションが無ければ 401", async (path) => {
    expect((await call("GET", path)).status).toBe(401);
  });

  it("未知のページは 404（任意の関数名を呼ばせない）", async () => {
    expect((await call("GET", "/api/app/admin/pages/constructor")).status).toBe(404);
  });
});

describe("一括インポートの /api/app ルート", () => {
  const paths = ["/api/app/import/candidates/modrinth", "/api/app/import/candidates/curseforge", "/api/app/import"];

  it.each(paths)("POST %s は他サイトからだと 403（CSRF）", async (path) => {
    expect((await call("POST", path, { origin: "https://evil.example" })).status).toBe(403);
  });

  it.each(paths)("POST %s はセッションが無ければ 401", async (path) => {
    expect((await call("POST", path, { origin: ORIGIN })).status).toBe(401);
  });
});

describe("レシピ表示設定の /api/app ルート", () => {
  const mutations: [string, string][] = [
    ["POST", "/api/app/projects/demo/recipes/hidden"],
    ["POST", "/api/app/projects/demo/recipes/list"],
    ["PATCH", "/api/app/projects/demo/recipes/name"],
    ["PATCH", "/api/app/projects/demo/recipes/settings"],
  ];

  it.each(mutations)("%s %s は他サイトからだと 403（CSRF）", async (method, path) => {
    expect((await call(method, path, { origin: "https://evil.example" })).status).toBe(403);
  });

  it.each(mutations)("%s %s はセッションが無ければ 401", async (method, path) => {
    expect((await call(method, path, { origin: ORIGIN })).status).toBe(401);
  });
});
