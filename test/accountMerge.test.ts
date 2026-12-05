import { describe, expect, it } from "vitest";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { DROPPED_TABLES, listMovedTables, listUserRefTables } from "@modparks/core/account/merge/userRefs";
import { buildMergeStatements, moveStatement } from "@modparks/core/account/merge/statements";
import { deriveTargetPatch, type MergeUserRow } from "@modparks/core/account/merge/targetPatch";
import { issueMergeCode, MERGE_CODE_TTL_SEC, verifyMergeCode } from "@modparks/core/account/merge/mergeCode";
import { issueLinkConflictToken, LINK_CONFLICT_TTL_SEC, verifyLinkConflictToken } from "@modparks/core/account/merge/linkConflict";

const dialect = new SQLiteSyncDialect();
const ids = { sourceId: "src", targetId: "tgt" };
const tableNames = () => listUserRefTables().map((t) => t.table);

describe("ユーザー参照の抽出", () => {
  it("引き継がない表はすべて schema 上で users を参照している（表名の変更で一覧が古くなるのを防ぐ）", () => {
    for (const name of DROPPED_TABLES) expect(tableNames()).toContain(name);
  });

  it("統合の個別処理が前提にしている表がすべて存在する", () => {
    for (const name of ["user_profiles", "user_settings", "point_accounts", "user_trust", "reward_allocations",
      "project_reward_shares", "user_follows", "developer_subscriptions", "project_members"]) {
      expect(tableNames()).toContain(name);
    }
  });

  it("参照列を含む一意制約がある表は UPDATE OR IGNORE になる", () => {
    const byName = new Map(listUserRefTables().map((t) => [t.table, t]));
    for (const name of ["favorites", "project_members", "user_profiles", "oauth_grants", "trust_events"]) {
      expect(byName.get(name)?.unique).toBe(true);
    }
    expect(byName.get("posts")?.unique).toBe(false);
  });

  it("参照列が2つある表は両方を付け替える", () => {
    const follows = listUserRefTables().find((t) => t.table === "user_follows");
    expect(follows?.columns.sort()).toEqual(["follower_id", "following_id"]);
  });
});

describe("統合の SQL", () => {
  it("1表1文で、統合される側の値だけを置き換える", () => {
    const posts = listMovedTables().find((t) => t.table === "posts")!;
    const { sql, params } = dialect.sqlToQuery(moveStatement(posts, ids));
    expect(sql).toBe(`UPDATE "posts" SET "author_id" = CASE WHEN "author_id" = ? THEN ? ELSE "author_id" END WHERE "author_id" = ?`);
    expect(params).toEqual(["src", "tgt", "src"]);
  });

  it("統合される側の ChreeID の紐付けは、account の付け替えより前に消す（無効化した ChreeID を統合先に残さないため）", () => {
    const texts = buildMergeStatements(ids, {}).map((s) => dialect.sqlToQuery(s).sql);
    const drop = texts.findIndex((t) => t.startsWith("DELETE FROM account WHERE"));
    const move = texts.findIndex((t) => t.includes('UPDATE "account"') || t.includes('UPDATE OR IGNORE "account"'));
    expect(drop).toBeGreaterThan(-1);
    expect(move).toBeGreaterThan(drop);
  });

  it("ChreeID の紐付けを引き継ぐときは消さずに付け替える（sub が変わらないため統合先でそのまま使える）", () => {
    const texts = buildMergeStatements(ids, {}, true).map((s) => dialect.sqlToQuery(s).sql);
    expect(texts.some((t) => t.startsWith("DELETE FROM account WHERE"))).toBe(false);
    expect(texts.some((t) => t.startsWith('UPDATE "account"'))).toBe(true);
  });

  it("統合される側の削除は、統合先の users 更新より前に来る（一意制約の衝突を避けるため）", () => {
    const texts = buildMergeStatements(ids, { githubId: "gh" }).map((s) => dialect.sqlToQuery(s).sql);
    const del = texts.findIndex((t) => t.startsWith("DELETE FROM users"));
    const patch = texts.findIndex((t) => t.startsWith("UPDATE users"));
    expect(del).toBeGreaterThan(-1);
    expect(patch).toBeGreaterThan(del);
  });
});

const user = (over: Partial<MergeUserRow> = {}): MergeUserRow => ({
  role: "user", email: null, emailVerified: null, passwordHash: null, githubId: null,
  premiumTier: "free", premiumUntil: null, ...over,
});
const now = new Date("2026-12-01T00:00:00Z");

describe("統合先へ反映する値", () => {
  it("管理者権限は管理者による統合でしか引き継がない", () => {
    expect(deriveTargetPatch(user({ role: "admin" }), user(), false, now).role).toBeUndefined();
    expect(deriveTargetPatch(user({ role: "admin" }), user(), true, now).role).toBe("admin");
  });

  it("ログイン手段は統合先に無いものだけ補う", () => {
    const source = user({ email: "a@example.test", passwordHash: "h", githubId: "1" });
    expect(deriveTargetPatch(source, user({ email: "b@example.test", githubId: "2" }), false, now)).toEqual({});
    expect(deriveTargetPatch(source, user(), false, now)).toMatchObject({ login: { email: "a@example.test", passwordHash: "h" }, githubId: "1" });
  });

  it("プレミアムは長く有効な方を残し、期限切れは無視する", () => {
    const later = new Date("2027-06-01T00:00:00Z"), sooner = new Date("2027-01-01T00:00:00Z");
    const expired = new Date("2026-01-01T00:00:00Z");
    expect(deriveTargetPatch(user({ premiumTier: "premium", premiumUntil: later }), user({ premiumTier: "premium", premiumUntil: sooner }), false, now).premium?.until).toEqual(later);
    expect(deriveTargetPatch(user({ premiumTier: "premium", premiumUntil: sooner }), user({ premiumTier: "premium", premiumUntil: later }), false, now).premium).toBeUndefined();
    expect(deriveTargetPatch(user({ premiumTier: "premium", premiumUntil: expired }), user(), false, now).premium).toBeUndefined();
    expect(deriveTargetPatch(user({ premiumTier: "premium" }), user({ premiumTier: "premium", premiumUntil: later }), false, now).premium?.until).toBeNull();
  });
});

describe("統合コード", () => {
  const secret = "test-secret";

  it("発行した ID を取り出せる", async () => {
    expect(await verifyMergeCode(secret, await issueMergeCode(secret, "user-1"))).toBe("user-1");
  });

  it("改ざん・別の鍵・期限切れは拒否する", async () => {
    const code = await issueMergeCode(secret, "user-1", 0);
    const [payload, mac] = code.split(".");
    const forged = `${btoa("user-2.9999999999").replace(/=+$/, "")}.${mac}`;
    expect(await verifyMergeCode(secret, forged, 0)).toBeNull();
    expect(await verifyMergeCode("other", code, 0)).toBeNull();
    expect(await verifyMergeCode(secret, code, (MERGE_CODE_TTL_SEC + 1) * 1000)).toBeNull();
    expect(await verifyMergeCode(secret, `${payload}`, 0)).toBeNull();
  });
});

describe("連携の衝突のトークン", () => {
  const secret = "test-secret";
  const conflict = { currentUserId: "user-b", otherUserId: "user-a" };

  it("ログイン中と相手の ID を取り出せる", async () => {
    expect(await verifyLinkConflictToken(secret, await issueLinkConflictToken(secret, conflict))).toEqual(conflict);
  });

  it("統合コードとは用途が違うので、互いに流用できない", async () => {
    expect(await verifyLinkConflictToken(secret, await issueMergeCode(secret, "user-b"))).toBeNull();
    expect(await verifyMergeCode(secret, await issueLinkConflictToken(secret, conflict))).toBeNull();
  });

  it("期限切れは拒否する", async () => {
    const token = await issueLinkConflictToken(secret, conflict, 0);
    expect(await verifyLinkConflictToken(secret, token, (LINK_CONFLICT_TTL_SEC + 1) * 1000)).toBeNull();
  });
});
