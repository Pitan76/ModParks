import type { Context, Hono } from "hono";
import { getDb } from "@modparks/core/db/client";
import { checkRateLimit, readClientIp } from "@modparks/core/rate-limit";
import { syncReleaseToProjects, verifyGithubSignature } from "@modparks/core/github/webhook";
import type { ApiWorkerEnv } from "../env";
import { githubImportDeps } from "./versions";
import { registerGithubAppSetupApi } from "./githubAppSetup";

type Env = { Bindings: ApiWorkerEnv };
type Ctx = Context<Env>;

/**
 * POST /api/webhooks/github — release の公開で、連携しているプロジェクトへ自動で取り込む。
 * 以前は Next のルート。URL は GitHub 側に登録済みなので変えない。応答の形も移設前と同じ。
 */
const ignored = (c: Ctx, reason: string) => c.json({ success: true, ignored: true, reason });

/** 署名が付いている＝ GitHub App 経由。検証に失敗したものは受け付けない。署名が無ければ同期のきっかけとしてだけ扱う */
async function rejectSignature(c: Ctx, rawBody: string): Promise<Response | null> {
  const signature = c.req.header("x-hub-signature-256");
  if (!signature) return null;
  const secret = c.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) {
    console.error("Received a signed GitHub webhook but GITHUB_WEBHOOK_SECRET is not set.");
    return c.json({ success: false, error: "Webhook secret is not configured" }, 500);
  }
  if (!(await verifyGithubSignature(rawBody, signature, secret))) return c.json({ success: false, error: "Invalid signature" }, 401);
  return null;
}

type ReleaseEvent = { action?: string; repository?: { full_name?: string }; release?: { id?: number } };

async function postWebhook(c: Ctx) {
  if (c.req.header("x-github-event") !== "release") return ignored(c, "Not a release event");

  const rawBody = await c.req.text();
  const rejected = await rejectSignature(c, rawBody);
  if (rejected) return rejected;

  let body: ReleaseEvent;
  try {
    body = JSON.parse(rawBody) as ReleaseEvent;
  } catch {
    return c.json({ success: false, error: "Invalid JSON" }, 400);
  }
  if (body.action !== "published" && body.action !== "released") return ignored(c, `Ignored action: ${body.action}`);

  const repo = body.repository?.full_name;
  const releaseId = body.release?.id;
  if (!repo || !releaseId) return c.json({ success: false, error: "Missing repository or release info" }, 400);

  // 認証が無いので、同じリポジトリ名で何度も叩けば同期を無制限に起こせる。
  // 正常な運用ではリリース公開時に数回届く程度なので、リポジトリ単位で 1 時間 10 回に制限する
  const db = getDb(c.env.DB);
  const limit = await checkRateLimit(db, "gh-webhook", 10, 60 * 60 * 1000, repo, readClientIp(c.req.raw.headers));
  if (!limit.success) return c.json({ success: false, error: "Too many requests" }, 429);

  const processed = await syncReleaseToProjects(db, githubImportDeps(c, db), repo, releaseId);
  if (processed === 0) return ignored(c, "No matching project found");
  return c.json({ success: true, processed });
}

export function registerGithubWebhookApi(app: Hono<Env>) {
  app.post("/api/webhooks/github", postWebhook);
  app.all("/api/webhooks/github", (c: Context) => c.body(null, 405));
  registerGithubAppSetupApi(app);
}
