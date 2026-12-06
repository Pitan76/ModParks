import JSZip from "jszip";
import { parse as parseToml } from "smol-toml";
import type { ModsToml } from "./modsToml";
import semver from "semver";
// 純粋データ側を参照する。@/lib/loaders 経由だと MUI/React が
// この解析コードのバンドルに巻き込まれるため。
import { MC_VERSIONS } from "@modparks/core/data/minecraftVersions";
import { AVAILABLE_LOADERS } from "@modparks/core/data/loaderIds";

export interface ParsedModInfo {
  detectedVersion: string;
  detectedLoaders: string[];
  detectedMcVersions: string[];
}

/**
 * JAR/ZIPファイルを解析し、Mod/Pluginのバージョン情報、対応ローダー、対応MCバージョンを抽出します。
 * クライアント側の File だけでなく、サーバー側（GitHub Release 取り込みなど）の
 * ArrayBuffer / Uint8Array も受け取れます。
 */
export async function parseModJar(file: File | ArrayBuffer | Uint8Array): Promise<ParsedModInfo> {
  const zip = new JSZip();
  const loadedZip = await zip.loadAsync(file);
  
  let detectedVersion = "";
  const detectedLoaders: string[] = [];
  const detectedMcVersions: string[] = [];

  // 1. Check fabric.mod.json
  const fabricJson = loadedZip.file("fabric.mod.json");
  if (fabricJson) {
    const content = await fabricJson.async("string");
    try {
      const parsed = JSON.parse(content);
      if (parsed.version && !parsed.version.includes("${")) detectedVersion = parsed.version;
      detectedLoaders.push("fabric");
      
      const mcDep = parsed.depends?.minecraft;
      if (mcDep) {
        const ranges: string[] = [];
        if (typeof mcDep === "string") ranges.push(mcDep);
        else if (Array.isArray(mcDep)) ranges.push(...mcDep);

        const satisfying = MC_VERSIONS.filter(v => ranges.some(range => {
          try {
            return semver.satisfies(v + (v.split(".").length === 2 ? ".0" : ""), range);
          } catch (e) {
            return v === range || range.includes(v);
          }
        }));
        detectedMcVersions.push(...satisfying);
      }
    } catch (e) { console.error("Failed to parse fabric.mod.json", e); }
  }

  // 2. Check META-INF/mods.toml (Forge)
  const forgeToml = loadedZip.file("META-INF/mods.toml");
  if (forgeToml) {
    const content = await forgeToml.async("string");
    try {
      const parsed = parseToml(content) as ModsToml;
      if (parsed.mods && parsed.mods[0]) {
        const modVersion = parsed.mods[0].version;
        if (modVersion && !modVersion.includes("${")) {
          detectedVersion = modVersion;
        }
      }
      detectedLoaders.push("forge");
      
      if (parsed.dependencies) {
         const deps = Object.values(parsed.dependencies).flat();
         const mcDep = deps.find(d => d.modId === "minecraft");
         const versionRange = mcDep?.versionRange;
         if (versionRange) {
           MC_VERSIONS.forEach(v => {
             const escaped = v.replace(/\./g, "\\.");
             const regex = new RegExp(`(?<![0-9.])${escaped}(?![0-9.])`);
             if (regex.test(versionRange)) detectedMcVersions.push(v);
           });
         }
      }
    } catch (e) { console.error("Failed to parse mods.toml", e); }
  }

  // 3. Check META-INF/neoforge.mods.toml
  const neoToml = loadedZip.file("META-INF/neoforge.mods.toml");
  if (neoToml) {
    const content = await neoToml.async("string");
    try {
      const parsed = parseToml(content) as ModsToml;
      if (parsed.mods && parsed.mods[0]) {
        const modVersion = parsed.mods[0].version;
        if (modVersion && !modVersion.includes("${")) {
          detectedVersion = modVersion;
        }
      }
      detectedLoaders.push("neoforge");
      
      if (parsed.dependencies) {
         const deps = Object.values(parsed.dependencies).flat();
         const mcDep = deps.find(d => d.modId === "minecraft");
         const versionRange = mcDep?.versionRange;
         if (versionRange) {
           MC_VERSIONS.forEach(v => {
             const escaped = v.replace(/\./g, "\\.");
             const regex = new RegExp(`(?<![0-9.])${escaped}(?![0-9.])`);
             if (regex.test(versionRange)) detectedMcVersions.push(v);
           });
         }
      }
    } catch (e) { console.error("Failed to parse neoforge.mods.toml", e); }
  }

  // 4. Check quilt.mod.json (Quilt)
  const quiltJson = loadedZip.file("quilt.mod.json");
  if (quiltJson) {
    const content = await quiltJson.async("string");
    try {
      const parsed = JSON.parse(content);
      const ql = parsed.quilt_loader;
      if (ql?.version && !String(ql.version).includes("${")) detectedVersion = ql.version;
      detectedLoaders.push("quilt");

      const mcDep = (ql?.depends as { id?: string; versions?: string | string[] }[] | undefined)?.find(d => d?.id === "minecraft");
      const range = typeof mcDep === "object" ? mcDep?.versions : undefined;
      if (range) {
        const ranges = Array.isArray(range) ? range : [range];
        MC_VERSIONS.forEach(v => {
          if (ranges.some(r => typeof r === "string" && r.includes(v))) detectedMcVersions.push(v);
        });
      }
    } catch (e) { console.error("Failed to parse quilt.mod.json", e); }
  }

  // 5. Check plugin.yml (Bukkit / Spigot / Paper)
  const pluginYml = loadedZip.file("plugin.yml");
  if (pluginYml) {
    const content = await pluginYml.async("string");
    try {
      const versionMatch = content.match(/^version:\s*["']?([^"'\r\n]+)["']?/m);
      if (versionMatch && !versionMatch[1].includes("${")) detectedVersion = versionMatch[1].trim();
      // api-version (例: 1.20) から対応MCバージョンを推定
      const apiMatch = content.match(/^api-version:\s*["']?([^"'\r\n]+)["']?/m);
      if (apiMatch) {
        const api = apiMatch[1].trim();
        MC_VERSIONS.forEach(v => { if (v === api || v.startsWith(api + ".")) detectedMcVersions.push(v); });
      }
      detectedLoaders.push("paper");
    } catch (e) { console.error("Failed to parse plugin.yml", e); }
  }

  // Filter valid loaders only
  const validLoaders = detectedLoaders.filter(l => AVAILABLE_LOADERS.includes(l));

  return {
    detectedVersion,
    detectedLoaders: Array.from(new Set(validLoaders)),
    detectedMcVersions: Array.from(new Set(detectedMcVersions)),
  };
}
