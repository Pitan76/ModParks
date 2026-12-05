import { describe, expect, it } from "vitest";
import { parsePresignRequest } from "../packages/core/src/upload/presign";
import { checkUploadKey } from "../packages/core/src/upload/direct";
import type { Database } from "../packages/core/src/db/client";

/** DB に届く前に判定が決まる経路だけを検査する。届いたら失敗させる */
const db = new Proxy({}, { get() { throw new Error("DB must not be reached"); } }) as unknown as Database;
const actor = { id: "user-a", isAdmin: false };

describe("署名付き URL の本文検証", () => {
  it("type に任意の値（パス）を入れても通らない", () => {
    expect(parsePresignRequest({ fileName: "a.png", contentType: "image/png", type: "../evil", fileSize: 10, projectSlug: "p" }).ok).toBe(false);
  });

  it("fileSize が無ければ通らない（署名に焼き込めないため）", () => {
    expect(parsePresignRequest({ fileName: "a.png", contentType: "image/png", type: "icon", projectSlug: "p" }).ok).toBe(false);
  });

  it("上限を超えるサイズは 413", () => {
    const r = parsePresignRequest({ fileName: "a.png", contentType: "image/png", type: "icon", fileSize: 100 * 1024 * 1024, projectSlug: "p" });
    expect(r.ok === false && r.status).toBe(413);
  });
});

describe("Worker 経由アップロードのキー検証", () => {
  it("本人のアバターは書ける", async () => {
    expect((await checkUploadKey(db, "avatar/user-a/1/x.png", actor)).ok).toBe(true);
  });

  it("他人のアバターは書けない", async () => {
    expect((await checkUploadKey(db, "avatar/user-b/1/x.png", actor)).ok).toBe(false);
  });

  it("許可されていない接頭辞は書けない", async () => {
    expect((await checkUploadKey(db, "backups/x.json", actor)).ok).toBe(false);
  });

  it("未保存プロジェクト用キーは本人のアイコンだけ", async () => {
    expect((await checkUploadKey(db, "icon/new-project/user-a/1/id/x.png", actor)).ok).toBe(true);
    expect((await checkUploadKey(db, "icon/new-project/user-b/1/id/x.png", actor)).ok).toBe(false);
    expect((await checkUploadKey(db, "mod/new-project/user-a/1/id/x.jar", actor)).ok).toBe(false);
  });
});
