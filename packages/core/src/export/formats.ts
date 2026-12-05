import type { AppLocale } from "@modparks/core/i18n/locales";

/**
 * アカウントデータのエクスポート本文の組み立て。
 *
 * 文言は設定画面の言語設定（user_settings.locale）に従う。
 * リクエストのロケールではなく本人の設定を見るのは、エクスポートが
 * 「その人のためのファイル」であって、閲覧中の画面の言語とは独立しているため。
 *
 * ステータスや種別は enum の値をそのまま出す（翻訳しない）。
 * 機械可読なデータとして再取り込みできる形を優先する。
 */

/** 翻訳関数。Export 名前空間の文言を引く */
export type Translate = (key: string) => string;

/** 日付表記のロケール。表示言語に合わせる */
const DATE_LOCALES: Record<AppLocale, string> = {
  ja: "ja-JP",
  en: "en-US",
};

export const dateLocale = (locale: AppLocale): string => DATE_LOCALES[locale] ?? DATE_LOCALES.ja;

export type ExportData = {
  user: { id?: string; email?: string | null; createdAt?: Date | string | null };
  profile?: { username?: string | null; displayName?: string | null; bio?: string | null } | null;
  stats: { projectsCount: number; ideasCount: number; collectionsCount: number; commentsCount: number };
  projects: {
    slug: string;
    name: string;
    description: string;
    type: string;
    status: string;
    downloads: number;
    totalDownloads: number | null;
    externalDownloads: unknown;
  }[];
  ideas: { title: string; status: string }[];
};

/** CSV の1セルを安全に囲う */
const csvCell = (value: unknown): string => `"${String(value ?? "").replace(/"/g, '""')}"`;

/** プロフィールと集計値だけの1行CSV */
export function buildCsv(data: ExportData, text: Translate): string {
  const header = [
    text("userId"),
    text("username"),
    text("displayName"),
    text("email"),
    text("createdAt"),
    text("projectsCount"),
    text("ideasCount"),
    text("listsCount"),
    text("commentsCount"),
  ];

  const row = [
    data.user.id || "",
    data.profile?.username || "",
    data.profile?.displayName || "",
    data.user.email || "",
    data.user.createdAt ? new Date(data.user.createdAt).toISOString() : "",
    data.stats.projectsCount,
    data.stats.ideasCount,
    data.stats.collectionsCount,
    data.stats.commentsCount,
  ];

  return [header.join(","), row.map(csvCell).join(",")].join("\n");
}

/** ダウンロード数の内訳。外部プラットフォーム分があるときだけ括弧で添える */
function downloadsText(project: ExportData["projects"][number]): string {
  const ext = (project.externalDownloads as Record<string, number>) || {};
  const modrinth = ext.modrinth || 0;
  const curseforge = ext.curseforge || 0;

  let text = `${project.totalDownloads || project.downloads}`;
  if (modrinth > 0 || curseforge > 0) {
    text += ` (ModParks: ${project.downloads}`;
    if (modrinth > 0) text += `, Modrinth: ${modrinth}`;
    if (curseforge > 0) text += `, CurseForge: ${curseforge}`;
    text += `)`;
    return text;
  }
  if (project.totalDownloads && project.totalDownloads !== project.downloads) {
    text += ` (ModParks: ${project.downloads})`;
  }
  return text;
}

/**
 * Markdown / プレーンテキストの記号。md のときだけ装飾を付ける。
 * プレーンテキストの行頭記号は言語に合わせる（`・` は日本語の組版にしか馴染まない）。
 */
const marks = (isMd: boolean, locale: AppLocale) => ({
  h1: isMd ? "# " : "",
  h2: isMd ? "## " : "",
  li: isMd || locale !== "ja" ? "- " : "・",
  b: isMd ? "**" : "",
});

/**
 * Markdown またはプレーンテキストのレポートを組み立てる。
 * @param isMd true なら Markdown、false ならプレーンテキスト
 */
export function buildTextReport(data: ExportData, text: Translate, locale: AppLocale, isMd: boolean): string {
  const { h1, h2, li, b } = marks(isMd, locale);
  const notSet = text("notSet");
  const formatDate = (value: Date | string) => new Date(value).toLocaleString(dateLocale(locale));
  const field = (label: string, value: unknown) => `${li}${b}${label}${b}: ${value}\n`;

  let content = `${h1}${text("title")}\n\n`;
  content += `${text("exportedAt")}: ${formatDate(new Date())}\n\n`;

  content += `${h2}${text("profileSection")}\n`;
  content += field(text("userId"), data.user.id);
  content += field(text("username"), data.profile?.username);
  content += field(text("displayName"), data.profile?.displayName || notSet);
  content += field(text("email"), data.user.email);
  content += field(text("registeredAt"), data.user.createdAt ? formatDate(data.user.createdAt) : "");
  content += `${li}${b}${text("bio")}${b}:\n${data.profile?.bio || notSet}\n\n`;

  content += `${h2}${text("statsSection")}\n`;
  content += field(text("projectsCount"), data.stats.projectsCount);
  content += field(text("ideasCount"), data.stats.ideasCount);
  content += field(text("collectionsCount"), data.stats.collectionsCount);
  content += field(text("commentsCount"), data.stats.commentsCount);
  content += "\n";

  content += `${h2}${text("projectsSection")}\n`;
  if (data.projects.length === 0) {
    content += `${text("noProjects")}\n`;
  } else {
    for (const p of data.projects) {
      const dlText = downloadsText(p);
      if (isMd) {
        content += `### ${p.name} (${p.slug})\n${p.description || text("noDescription")}\n\n`;
        content += `${text("status")}: ${p.status}\n${text("downloads")}: ${dlText}\n${text("type")}: ${p.type}\n\n`;
      } else {
        content += `${li}${p.name} (${p.slug}) - ${text("type")}: ${p.type}, ${text("status")}: ${p.status}, ${text("downloads")}: ${dlText}\n`;
      }
    }
  }
  content += "\n";

  content += `${h2}${text("ideasSection")}\n`;
  if (data.ideas.length === 0) {
    content += `${text("noIdeas")}\n`;
  } else {
    for (const idea of data.ideas) {
      content += `${li}${idea.title} - ${text("status")}: ${idea.status}\n`;
    }
  }
  content += "\n";

  return content;
}
