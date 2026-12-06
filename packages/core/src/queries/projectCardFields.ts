/**
 * プロジェクトのカードが読む列。一覧クエリは全列を返すため、API で返すときはここに絞る
 * （公開範囲や Webhook URL のような表示しない値を手元へ渡さないため）。
 * 画面側の toProjectCardData（lib/queries/projectCardData.ts）と同じ列を保つこと。
 */
export const PROJECT_CARD_FIELDS = [
  "id", "slug", "title", "body", "iconUrl", "type", "license", "downloads", "totalDownloads", "externalDownloads",
  "modrinthId", "curseforgeId", "tags", "authorUsername", "authorDisplayName", "authorAvatarUrl", "updatedAt", "aiGenerated",
] as const;

type CardField = (typeof PROJECT_CARD_FIELDS)[number];

export function pickProjectCardFields<T extends Record<CardField, unknown>>(row: T): Pick<T, CardField> {
  return Object.fromEntries(PROJECT_CARD_FIELDS.map((k) => [k, row[k]])) as Pick<T, CardField>;
}
