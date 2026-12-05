/** 1 ユーザーがピン留めできる最大件数 */
export const MAX_PINS = 6;

export type PinItemType = "project" | "idea";
export type PinRef = { itemType: PinItemType; itemId: string };

/** API の入口から来る値は型を信用できないため、保存前に確かめる */
export function isPinItemType(value: unknown): value is PinItemType {
  return value === "project" || value === "idea";
}
