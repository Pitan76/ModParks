import { describe, expect, it } from "vitest";
import { rpContextFromUrl } from "@modparks/core/settings/passkeys";

describe("rpContextFromUrl", () => {
  it("本番は https のホスト名を RP ID にする", () => {
    expect(rpContextFromUrl("https://modparks.pitan76.net/api/app/passkeys")).toEqual({
      rpId: "modparks.pitan76.net", origin: "https://modparks.pitan76.net", rpName: "ModParks",
    });
  });

  it("開発環境はポート付きの origin のまま、RP ID はポートを除く", () => {
    expect(rpContextFromUrl("http://localhost:3000/api/app/passkeys")).toEqual({
      rpId: "localhost", origin: "http://localhost:3000", rpName: "ModParks",
    });
  });
});
