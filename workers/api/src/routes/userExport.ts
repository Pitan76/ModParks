import type { Context, Hono } from "hono";
import { collectUserExport } from "@modparks/core/export/userData";
import { buildCsv, buildTextReport, type ExportData } from "@modparks/core/export/formats";
import type { ApiWorkerEnv } from "../env";
import { requireSession } from "../requireSession";
import { exportTextFor } from "../exportText";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * 本人のアカウントデータのダウンロード（/api/app/user/export?format=json|csv|md|txt）。
 * 以前は Next の /api/user/export。文言は閲覧中の画面ではなく本人の言語設定に合わせる。
 */
const download = (body: string, type: string, filename: string) =>
  new Response(body, { headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" } });

async function getExport(c: Ctx) {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const format = c.req.query("format") || "json";
  if (!["json", "csv", "md", "txt"].includes(format)) return c.json({ error: "Invalid format" }, 400);

  const { data, locale } = await collectUserExport(auth.db, auth.userId);
  const id = auth.userId;
  if (format === "json") return download(JSON.stringify(data), "application/json", `modparks_data_${id}.json`);

  const text = exportTextFor(locale);
  if (format === "csv") return download(buildCsv(data as ExportData, text.t), "text/csv; charset=utf-8", `modparks_profile_${id}.csv`);

  const isMd = format === "md";
  return download(buildTextReport(data as ExportData, text.t, text.locale, isMd), isMd ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8", `modparks_data_${id}.${format}`);
}

export function registerUserExportApi(app: Hono<Env>) {
  app.get("/api/app/user/export", getExport);
  app.all("/api/app/user/export", (c: Context) => c.body(null, 405));
}
