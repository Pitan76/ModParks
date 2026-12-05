import { describe, expect, it } from "vitest";
import { recipeAdminTarget, isRecipeAdminOp } from "../packages/core/src/admin/recipeCdn";

describe("recipeAdminTarget", () => {
  it("一覧に無い操作は受けない", () => {
    expect(isRecipeAdminOp("reindex")).toBe(true);
    expect(isRecipeAdminOp("delete-everything")).toBe(false);
    expect(isRecipeAdminOp("../secret")).toBe(false);
  });

  it("ネームスペースの / や ? は符号化し、別の操作へ化けさせない", () => {
    expect(recipeAdminTarget("purge", { namespace: "../reindex?x" })).toEqual({ path: "/admin/purge/..%2Freindex%3Fx", params: {} });
  });

  it.each([["..", "a"], ["mod", "../../reindex"], ["mod", "a/./b"]])("namespace=%s folder=%s は上の階層へ抜けるので断る", (namespace, folder) => {
    expect(recipeAdminTarget("clean", { namespace, folder })).toEqual({ error: "Namespace and folder are required" });
  });

  it("render3d のパスは階層を保ったまま符号化する", () => {
    expect(recipeAdminTarget("render3d", { namespace: "mod", path: "item/gear wheel", format: "png" })).toEqual({ path: "/admin/render3d/mod/item/gear%20wheel", params: { format: "png" } });
  });

  it("必須の値が無ければ CDN を呼ばずに断る", () => {
    expect(recipeAdminTarget("clean", { namespace: "mod" })).toEqual({ error: "Namespace and folder are required" });
    expect(recipeAdminTarget("purge", {})).toEqual({ error: "Namespace is required" });
  });

  it("空の上限は送らない（変更しない扱い）", () => {
    expect(recipeAdminTarget("limits-set", { identity: "i1", ns: "", daily: "5" })).toEqual({ path: "/admin/limits/set", params: { identity: "i1", daily: "5" } });
  });

  it("gc-images は apply が true のときだけ削除を指示する", () => {
    expect(recipeAdminTarget("gc-images", {})).toEqual({ path: "/admin/gc-images", params: {} });
    expect(recipeAdminTarget("gc-images", { apply: true })).toEqual({ path: "/admin/gc-images", params: { delete: "1" } });
  });
});
