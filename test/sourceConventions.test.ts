import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "../src");
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .map((name) => name.replaceAll("\\", "/"))
  .filter((name) => /\.tsx?$/.test(name))
  .map((name) => ({ name, code: readFileSync(join(SRC, name), "utf8") }));

const matching = (pattern: RegExp) => files.filter(({ code }) => pattern.test(code)).map(({ name }) => name).sort();

describe("静的書き出しで壊れる書き方", () => {
  it("Link と router は言語の接頭辞を自動で付けるため、手で重ねない", () => {
    expect(matching(/(href=\{|router\.(push|replace)\()`\/\$\{locale\}\//)).toEqual([]);
  });

  /** 書き出した HTML では router.refresh() で API の値が読み直されない。保存後の再表示は useRefreshData を利用する */
  it("router.refresh() は、画面を移動する処理と useRefreshData の中だけで呼ぶ", () => {
    expect(matching(/^(?!\s*(\*|\/\/)).*router\.refresh\(\)/m)).toEqual([
      "app/[locale]/login/page.tsx",
      "components/auth/PasskeyLoginButton.tsx",
      "components/layout/LocaleSyncer.tsx",
      "components/project/NewProjectForm.tsx",
      "components/settings/tabs/AccountTab.tsx",
      "lib/http/refreshData.tsx",
    ]);
  });
});
