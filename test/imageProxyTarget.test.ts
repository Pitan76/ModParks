import { describe, expect, it } from "vitest";
import { proxyImage } from "../packages/core/src/media/imageProxy";

/** 取得先の検査で断られる URL は、回数制限にも外部取得にも届かない */
const neverCalled = async () => { throw new Error("must not be reached"); };

describe("画像プロキシの取得先検査", () => {
  it.each([
    "http://example.com/a.png",
    "https://localhost/a.png",
    "https://127.0.0.1/a.png",
    "https://10.0.0.1/a.png",
    "https://169.254.169.254/latest/meta-data",
    "https://192.168.1.1/a.png",
    "https://[::1]/a.png",
  ])("%s は 400", async (url) => {
    expect((await proxyImage(url, neverCalled)).status).toBe(400);
  });

  it("url が無ければ 400", async () => {
    expect((await proxyImage(undefined, neverCalled)).status).toBe(400);
  });
});
