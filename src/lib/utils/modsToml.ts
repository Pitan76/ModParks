/**
 * Forge / NeoForge の META-INF/mods.toml を解析した結果のうち、本サービスで読む項目。
 * TOML のパーサーは値の形を保証しないため、すべて省略可能として扱う。
 */
export type ModsToml = {
  mods?: ModsTomlEntry[];
  dependencies?: Record<string, ModsTomlDependency[]>;
};

export type ModsTomlEntry = {
  modId?: string;
  displayName?: string;
  description?: string;
  version?: string;
  license?: string;
  issueTrackerURL?: string;
  logoFile?: string;
};

export type ModsTomlDependency = {
  modId?: string;
  versionRange?: string;
};
