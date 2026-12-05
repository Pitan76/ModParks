import { describe, expect, it } from "vitest";
import { verifyGithubSignature } from "../packages/core/src/github/webhook";

/** GitHub と同じ手順で署名を作る（テスト用の架空のシークレット） */
async function sign(body: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return "sha256=" + [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

describe("GitHub Webhook の署名検証", () => {
  const body = JSON.stringify({ action: "published", release: { id: 1 } });

  it("同じシークレットの署名は通る", async () => {
    expect(await verifyGithubSignature(body, await sign(body, "test-secret"), "test-secret")).toBe(true);
  });

  it("別のシークレットの署名は通らない", async () => {
    expect(await verifyGithubSignature(body, await sign(body, "other"), "test-secret")).toBe(false);
  });

  it("本文を書き換えると通らない", async () => {
    expect(await verifyGithubSignature(body + " ", await sign(body, "test-secret"), "test-secret")).toBe(false);
  });
});
