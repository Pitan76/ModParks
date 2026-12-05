import { describe, expect, it } from "vitest";
import { isProbePath } from "../worker/probe-filter.js";

describe("isProbePath", () => {
  it.each(["/dev/.svn/entries", "/.git/config", "/.env", "/old/.DS_Store", "/wp-login.php", "/wp-admin/", "/cgi-bin/test", "/backup.sql", "/config.yml", "/vendor/phpunit/x"])("%s は探索とみなす", (path) => {
    expect(isProbePath(path)).toBe(true);
  });

  it.each(["/", "/ja/projects", "/ja/projects/my-mod", "/.well-known/openid-configuration", "/_next/static/chunks/a.js", "/api/download", "/ja/profile/someone", "/favicon.ico", "/sitemap.xml", "/api/r2/mod/x/config.yml", "/api/download/v1/settings.cfg"])("%s は通す", (path) => {
    expect(isProbePath(path)).toBe(false);
  });
});
