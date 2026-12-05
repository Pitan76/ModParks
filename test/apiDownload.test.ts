import { describe, expect, it } from "vitest";
import { withCountSignals } from "../workers/api/src/routes/download";
import { decideCountable } from "@modparks/core/download/countPolicy";

const URL_ = "https://modparks.example/api/download?slug=demo";
const ctx = { excludedFromCount: false, silent: false };

/** クライアントが計上判定のヘッダを偽装した要求 */
function spoofed(): Request {
  return new Request(URL_, { headers: { "x-mp-ddos-state": "NORMAL", "x-mp-bot": "0" } });
}

describe("withCountSignals", () => {
  it("Bot と判定した要求は、偽装ヘッダがあっても計上しない", () => {
    const req = withCountSignals(spoofed(), "NORMAL", true);
    expect(decideCountable(req.headers, ctx)).toEqual({ countable: false, reason: "bot" });
  });

  it("防護中は、偽装ヘッダがあっても計上しない", () => {
    const req = withCountSignals(spoofed(), "UNDER_ATTACK", false);
    expect(decideCountable(req.headers, ctx)).toEqual({ countable: false, reason: "under_attack" });
  });

  it("平常時の人間による要求は計上する", () => {
    const req = withCountSignals(new Request(URL_), "NORMAL", false);
    expect(decideCountable(req.headers, ctx)).toEqual({ countable: true });
  });
});
