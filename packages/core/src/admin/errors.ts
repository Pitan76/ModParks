/**
 * 管理操作で、入力や対象の状態が理由で断るときの例外。
 * modparks-api はこれだけを 422 と文言で返し、画面はそれをそのまま表示する
 * （Server Action の頃に例外の message を出していたのと同じ見え方にするため）。
 * それ以外の例外は 500 にして中身を出さない。
 */
export class AdminActionError extends Error {}
