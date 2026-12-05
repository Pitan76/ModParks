/**
 * 期限付きの署名済みトークン。統合の本人確認に使う値を、DB に保存せずに持ち回るため。
 *
 * 用途（purpose）を署名に含める。別の用途で発行したトークンを流用させないため。
 * 値は "." で区切って埋め込むので、"." を含まない値（利用者 ID など）だけを入れること。
 */

const encoder = new TextEncoder();

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sign(secret: string, purpose: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(`${purpose}:${payload}`));
  return base64Url(new Uint8Array(mac));
}

/** 長さの違いと内容の違いで比較時間が変わらないよう、全バイトを比べる */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** 外から来た文字列なので、壊れていれば null にする */
function decodePayload(encoded: string): string | null {
  try {
    return atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return null;
  }
}

/** values を埋め込んだトークンを発行する */
export async function issueSignedToken(secret: string, purpose: string, values: string[], ttlSec: number, now = Date.now()): Promise<string> {
  const payload = [...values, String(Math.floor(now / 1000) + ttlSec)].join(".");
  return `${base64Url(encoder.encode(payload))}.${await sign(secret, purpose, payload)}`;
}

/**
 * トークンを検証し、埋め込んだ値を返す。改ざん・期限切れ・形式不正・個数違いはいずれも null
 * @param count 埋め込んだ値の個数
 */
export async function verifySignedToken(secret: string, purpose: string, token: string, count: number, now = Date.now()): Promise<string[] | null> {
  const [encoded, mac, extra] = token.trim().split(".");
  if (!encoded || !mac || extra !== undefined) return null;

  const payload = decodePayload(encoded);
  if (payload === null || !safeEqual(mac, await sign(secret, purpose, payload))) return null;

  const parts = payload.split(".");
  if (parts.length !== count + 1 || parts.some((p) => p === "")) return null;
  if (Number(parts[count]) * 1000 < now) return null;
  return parts.slice(0, count);
}
