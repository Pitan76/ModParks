import { describe, expect, it } from "vitest";
import { resolveDataRoute, resolveStaticRoute, shellPathOf } from "../worker/static-route.js";

const resolve = (path: string, cookieLocale = "ja") => resolveStaticRoute(new URL(`https://example.test${path}`), cookieLocale);

describe("resolveStaticRoute", () => {
  it("既定言語の公開ページは接頭辞なしの URL で /ja のファイルを返す", () => {
    expect(resolve("/projects/sample-mod")).toEqual({ asset: "/ja/projects/sample-mod", shell: "/ja/projects/_", locale: "ja" });
    expect(resolve("/")).toEqual({ asset: "/ja", shell: null, locale: "ja" });
  });

  it("英語の公開ページは /en のファイルを返す（Cookie は見ない）", () => {
    expect(resolve("/en/ideas/sample-idea", "ja")).toEqual({ asset: "/en/ideas/sample-idea", shell: "/en/ideas/_", locale: "en" });
  });

  it("/ja/... は接頭辞なしへ 301。クエリは保つ", () => {
    expect(resolve("/ja/projects?page=2")).toEqual({ redirect: { location: "/projects?page=2", status: 301 }, locale: "ja" });
  });

  it("非公開の画面は接頭辞なしで、Cookie の言語のファイルを返す", () => {
    expect(resolve("/settings/account", "en")).toEqual({ asset: "/en/settings/account", shell: null, locale: "en" });
    expect(resolve("/admin/trust/u1", "ja")).toEqual({ asset: "/ja/admin/trust/u1", shell: "/ja/admin/trust/_", locale: "ja" });
  });

  it("非公開の画面の接頭辞つきは接頭辞なしへ 307 で寄せ、言語を Cookie に残す", () => {
    expect(resolve("/en/dashboard")).toEqual({ redirect: { location: "/dashboard", status: 307 }, locale: "en" });
  });

  it("入口だけのページ・旧 URL は 307 で転送する", () => {
    expect(resolve("/settings")).toEqual({ redirect: { location: "/settings/profile", status: 307 }, locale: "ja" });
    expect(resolve("/en/settings/api-keys")).toEqual({ redirect: { location: "/settings/developer", status: 307 }, locale: "en" });
  });

  it("末尾のスラッシュは落とす", () => {
    expect(resolve("/projects/sample-mod/")).toMatchObject({ asset: "/ja/projects/sample-mod" });
  });
});

describe("shellPathOf", () => {
  it.each([
    ["/projects/a", "/projects/_"],
    ["/projects/a/edit", "/projects/_/edit"],
    ["/projects/a/versions/new", "/projects/_/versions/new"],
    ["/projects/a/versions/v1", "/projects/_/versions/_"],
    ["/lists/l1", "/lists/_"],
    ["/profile/someone", "/profile/_"],
  ])("%s は %s", (path, shell) => {
    expect(shellPathOf(path)).toBe(shell);
  });

  it.each(["/", "/projects", "/settings/account", "/projects/a/b/c"])("%s は空の画面を持たない", (path) => {
    expect(shellPathOf(path)).toBeNull();
  });
});

describe("resolveDataRoute", () => {
  const resolveData = (path: string, cookieLocale = "ja") => resolveDataRoute(new URL(`https://example.test${path}`), cookieLocale);

  it.each([
    ["/login.txt?_rsc=a", "/ja/login.txt", "/ja/login"],
    ["/index.txt", "/ja.txt", "/ja"],
    ["/login/__next.$d$locale.txt", "/ja/login/__next.%24d%24locale.txt", "/ja/login"],
    ["/__next._tree.txt", "/ja/__next._tree.txt", "/ja"],
    ["/projects/sample-mod/__next._tree.txt", "/ja/projects/sample-mod/__next._tree.txt", "/ja/projects/sample-mod"],
  ])("%s は %s を返す", (path, asset, renderedPath) => {
    expect(resolveData(path)).toEqual({ asset, renderedPath });
  });

  it("非公開の画面は Cookie の言語のファイルを返す", () => {
    expect(resolveData("/dashboard.txt", "en")).toEqual({ asset: "/en/dashboard.txt", renderedPath: "/en/dashboard" });
  });

  it.each(["/settings.txt", "/favicon.ico", "/sitemap.xml"])("%s は対象にしない", (path) => {
    expect(resolveData(path)).toBeNull();
  });
});
