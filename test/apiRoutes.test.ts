import { readFileSync } from "node:fs";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { buildProjectDownloadUrl, buildSilentDownloadUrl, buildVersionDownloadUrl } from "@modparks/core/utils/downloadUrl";

const HOST = "modparks.pitan76.net";
const config = parse(readFileSync(new URL("../workers/api/wrangler.toml", import.meta.url), "utf8")) as { routes: { pattern: string }[] };
const patterns = config.routes.map((route) => route.pattern);

/** Cloudflare の route の照合。クエリ文字列も照合の対象になり、* は任意の文字列に一致する */
const matches = (pattern: string, path: string) => {
  const source = pattern.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${source}$`).test(`${HOST}${path}`);
};

const reachesApi = (path: string) => patterns.some((pattern) => matches(pattern, path));

describe("modparks-api の route", () => {
  it.each(patterns)("%s はクエリ付きの URL にも一致する", (pattern) => {
    const path = pattern.slice(HOST.length).replace(/\*$/, "");
    expect(matches(pattern, `${path}?a=1`)).toBe(true);
  });

  it.each([
    buildVersionDownloadUrl("v1"),
    buildProjectDownloadUrl("sample-mod", { loaders: ["fabric"], mcVersions: ["1.20.1"] }),
    buildSilentDownloadUrl("sample-mod"),
    "/api/image-proxy?url=https%3A%2F%2Fexample.test%2Fa.png",
    "/api/github/app/setup?installation_id=1",
    "/api/app/public/versions/v1?locale=ja",
    "/api/v2/projects?limit=1",
    "/feed.xml",
  ])("%s は modparks-api に届く", (path) => {
    expect(reachesApi(path)).toBe(true);
  });

  it.each(["/", "/projects?page=2", "/projects/sample-mod", "/sitemap.xml", "/_next/static/chunks/a.js"])("%s は本体に残る", (path) => {
    expect(reachesApi(path)).toBe(false);
  });
});
