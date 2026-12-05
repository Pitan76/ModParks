import { and, eq } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import type { Database } from "@modparks/core/db/client";
import { posts, projects, projectTags, userSettings, ideas } from "@modparks/core/db/schema";
import { createProjectSchema } from "@modparks/core/validations";
import { vk } from "@modparks/core/validationKeys";

/**
 * 新規プロジェクトの作成。応答の形は移設前の Next ルート（/api/projects）と同じ。
 * 入力エラーは項目ごとの翻訳キーで返す（画面側で翻訳する）。
 */
type FieldErrors = Record<string, string[] | undefined>;
export type CreateProjectResult = { ok: true; slug: string } | { ok: false; error: FieldErrors };

const optional = (form: FormData, name: string): string | null => {
  const v = form.get(name);
  return typeof v === "string" && v ? v : null;
};

function readForm(form: FormData) {
  return {
    name: form.get("name"), slug: form.get("slug"), description: form.get("description"),
    type: form.get("type"), license: form.get("license"), sourceUrl: form.get("sourceUrl"),
    links: form.get("links"), tags: form.getAll("tags"),
  };
}

/** 本人の既定値（公開範囲・コメント・レシピ）。設定行が無ければ下書き・無効 */
async function readDefaults(db: Database, userId: string) {
  const s = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).get();
  return {
    visibility: (s?.defaultProjectStatus ?? "draft") as "public" | "unlisted" | "private" | "draft",
    commentsEnabled: s?.defaultCommentsEnabled ?? false,
    recipesEnabled: s?.defaultRecipesEnabled ?? false,
  };
}

/** 元にしたアイデアを実現済みにする */
async function fulfillIdea(db: Database, ideaId: string) {
  await db.batch([
    db.update(ideas).set({ status: "fulfilled" }).where(eq(ideas.id, ideaId)),
    db.update(posts).set({ updatedAt: new Date() }).where(eq(posts.id, ideaId)),
  ]);
}

export async function createProject(db: Database, userId: string, form: FormData): Promise<CreateProjectResult> {
  const parsed = createProjectSchema.safeParse(readForm(form));
  if (!parsed.success) return { ok: false, error: parsed.error.flatten().fieldErrors };

  const { name, slug, description, type, license, sourceUrl, links, tags } = parsed.data;
  const taken = await db.select({ id: posts.id }).from(posts).where(and(eq(posts.kind, "project"), eq(posts.slug, slug))).get();
  if (taken) return { ok: false, error: { slug: [vk("slugTaken")] } };

  const id = createId();
  const defaults = await readDefaults(db, userId);
  const ideaId = optional(form, "ideaId");

  // posts と projects は必ず同時に作る（DESIGN.md 12章）。D1 は transaction() 非対応のため batch を使う
  await db.batch([
    db.insert(posts).values({ id, authorId: userId, kind: "project", slug, title: name, body: description, bodyFormat: "markdown", visibility: defaults.visibility }),
    db.insert(projects).values({
      id, type, license, sourceUrl: sourceUrl || null, links: links || null, iconUrl: optional(form, "iconUrl"),
      modrinthId: optional(form, "modrinthId"), curseforgeId: optional(form, "curseforgeId"), issueTrackerUrl: optional(form, "issueTrackerUrl"),
      externalDownloads: {}, commentsEnabled: defaults.commentsEnabled, recipesEnabled: defaults.recipesEnabled, sourceIdeaId: ideaId,
    }),
  ]);

  if (ideaId) await fulfillIdea(db, ideaId);
  if (tags.length > 0) await db.insert(projectTags).values(tags.map((tag) => ({ projectId: id, tag }))).run();
  return { ok: true, slug };
}
