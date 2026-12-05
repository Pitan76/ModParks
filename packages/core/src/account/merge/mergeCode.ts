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
const encoder = new TextEncoder();

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sign(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(`${PURPOSE}:${payload}`));
  return base64Url(new Uint8Array(mac));
}

/** 長さの違いと内容の違いで比較時間が変わらないよう、全バイトを比べる */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** 統合される側の ID を埋め込んだコードを発行する */
export async function issueMergeCode(secret: string, sourceId: string, now = Date.now()): Promise<string> {
  const exp = Math.floor(now / 1000) + MERGE_CODE_TTL_SEC;
  const payload = `${sourceId}.${exp}`;
  return `${base64Url(encoder.encode(payload))}.${await sign(secret, payload)}`;
}

/** コードを検証し、統合される側の ID を返す。改ざん・期限切れ・形式不正はいずれも null */
export async function verifyMergeCode(secret: string, code: string, now = Date.now()): Promise<string | null> {
  const [encoded, mac] = code.trim().split(".");
  if (!encoded || !mac) return null;

  let payload: string;
  try {
    payload = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return null;
  }

  if (!safeEqual(mac, await sign(secret, payload))) return null;
  const [sourceId, exp] = payload.split(".");
  if (!sourceId || Number(exp) * 1000 < now) return null;
  return sourceId;
}
