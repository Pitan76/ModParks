import { describe, expect, it } from "vitest";
import { decideRebuild } from "@modparks/core/rebuild/trigger";

const state = (paths: string, edits: string) => ({ paths, edits });

describe("decideRebuild", () => {
  it("前回の値が無ければ起動する", () => {
    expect(decideRebuild(null, state("a", "1"), false)).toBe("paths");
  });

  it("パスの集合が変われば、本文の確認をしない回でも起動する", () => {
    expect(decideRebuild(state("a", "1"), state("b", "1"), false)).toBe("paths");
  });

  it("本文の更新は、本文を確かめる回だけ起動する", () => {
    expect(decideRebuild(state("a", "1"), state("a", "2"), false)).toBeNull();
    expect(decideRebuild(state("a", "1"), state("a", "2"), true)).toBe("edits");
  });

  it("変化が無ければ起動しない", () => {
    expect(decideRebuild(state("a", "1"), state("a", "1"), true)).toBeNull();
  });
});
