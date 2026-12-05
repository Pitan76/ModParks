import { describe, expect, it } from "vitest";
import { isOAuthAppInput } from "@modparks/core/oauth/apps";

const valid = {
  name: "Demo", description: "", homepageUrl: "", logoUrl: "",
  redirectUris: ["https://example.test/callback"], scopes: ["read"], isConfidential: true,
};

describe("isOAuthAppInput", () => {
  it("すべての項目が正しい型なら通す", () => {
    expect(isOAuthAppInput(valid)).toBe(true);
  });

  it.each([
    ["redirectUris が文字列", { ...valid, redirectUris: "https://example.test" }],
    ["scopes に数値が混ざる", { ...valid, scopes: ["read", 1] }],
    ["isConfidential が文字列", { ...valid, isConfidential: "true" }],
    ["name が無い", { ...valid, name: undefined }],
  ])("%s なら弾く", (_label, input) => {
    expect(isOAuthAppInput(input as Record<string, unknown>)).toBe(false);
  });
});
