import { issueSignedToken, verifySignedToken } from "./signedToken";

/**
 * ログイン中に、別のアカウントに紐付いている外部アカウント（GitHub など）を連携しようとしたときの統合の案内。
 *
 * OAuth を通ったこと自体が、外部アカウントの持ち主（もう一方の ModParks アカウントに入れる本人）である証明になる。
 * その事実をこのトークンで統合の画面まで持ち回るため、統合コードの発行と入力は要らない。
 */

/** 有効期間。案内の画面で統合するかを決めるまでの時間として足りる長さに留める */
export const LINK_CONFLICT_TTL_SEC = 15 * 60;

const PURPOSE = "account-link-conflict";

export type LinkConflict = {
  /** ログインしていた利用者 */
  currentUserId: string;
  /** 外部アカウントが紐付いていた利用者 */
  otherUserId: string;
};

export const issueLinkConflictToken = (secret: string, conflict: LinkConflict, now = Date.now()) =>
  issueSignedToken(secret, PURPOSE, [conflict.currentUserId, conflict.otherUserId], LINK_CONFLICT_TTL_SEC, now);

/** トークンを検証する。改ざん・期限切れ・形式不正はいずれも null */
export async function verifyLinkConflictToken(secret: string, token: string, now = Date.now()): Promise<LinkConflict | null> {
  const values = await verifySignedToken(secret, PURPOSE, token, 2, now);
  if (!values) return null;
  return { currentUserId: values[0], otherUserId: values[1] };
}
