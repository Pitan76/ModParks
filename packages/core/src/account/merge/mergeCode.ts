import { issueSignedToken, verifySignedToken } from "./signedToken";

/**
 * 利用者自身による統合で、統合される側の本人確認に使うコード。
 *
 * 統合される側でログインしている間に発行し、統合先でログインし直して入力する。
 * 両方のアカウントにログインできることを確かめるため。署名付きの値にして DB に保存しないのは、
 * 発行状態を持つ表を増やさずに済ませるため（統合後は統合される側が消えるので、再利用されても無害）。
 */

/** 有効期間。アカウントを切り替えて入力するまでの時間として足りる長さに留める */
export const MERGE_CODE_TTL_SEC = 10 * 60;

const PURPOSE = "account-merge";

/** 統合される側の ID を埋め込んだコードを発行する */
export const issueMergeCode = (secret: string, sourceId: string, now = Date.now()) =>
  issueSignedToken(secret, PURPOSE, [sourceId], MERGE_CODE_TTL_SEC, now);

/** コードを検証し、統合される側の ID を返す。改ざん・期限切れ・形式不正はいずれも null */
export async function verifyMergeCode(secret: string, code: string, now = Date.now()): Promise<string | null> {
  const values = await verifySignedToken(secret, PURPOSE, code, 1, now);
  return values?.[0] ?? null;
}
