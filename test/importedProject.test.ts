import { describe, expect, it } from "vitest";
import { isImportedProject } from "@modparks/core/import/sources";

const valid = { id: "abc", name: "Demo Mod", slug: "demo-mod", description: "", type: "mod" };

describe("isImportedProject", () => {
  it("必須項目が揃っていて任意項目が文字列か空なら通す", () => {
    expect(isImportedProject({ ...valid, license: "MIT", iconUrl: null })).toBe(true);
  });

  it.each([
    ["種別が一覧に無い", { ...valid, type: "virus" }],
    ["slug が無い", { ...valid, slug: undefined }],
    ["任意項目が数値", { ...valid, sourceUrl: 1 }],
    ["オブジェクトでない", "demo"],
  ])("%s なら弾く", (_label, input) => {
    expect(isImportedProject(input)).toBe(false);
  });
});
