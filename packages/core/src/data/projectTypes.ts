export const CONTENT_TYPES = [
  "mod",
  "plugin",
  "resourcepack",
  "datapack",
  "shader",
  "modpack",
  /** mod 開発を支援する AI skill。配布物は skill 一式のアーカイブ */
  "skill",
  "other",
] as const;

export type ContentType = (typeof CONTENT_TYPES)[number];

/** 外部から受け取った値が既知の種別か */
export const isContentType = (value: unknown): value is ContentType =>
  typeof value === "string" && (CONTENT_TYPES as readonly string[]).includes(value);
