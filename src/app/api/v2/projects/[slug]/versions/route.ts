import { after } from "next/server";
import { revalidatePath } from "next/cache";
import * as handler from "@modparks/core/api/v2/projectVersions";
import { nextApiContext } from "@/lib/http/apiContext";
import { getR2Bucket } from "@/lib/r2";
import { nextJarClient } from "@/lib/services/jar";
import { nextScanContext } from "@/lib/actions/versionScan";

type Params = { params: Promise<{ slug: string }> };

export async function GET(request: Request, { params }: Params) {
  return handler.get(await nextApiContext(), request, await params);
}

export async function POST(request: Request, { params }: Params) {
  const base = await nextApiContext();
  const ctx: handler.VersionApiContext = {
    ...base,
    upload: {
      bucket: await getR2Bucket(),
      r2PublicUrl: process.env.R2_PUBLIC_URL,
      jar: nextJarClient,
      recipeCdn: { url: process.env.NEXT_PUBLIC_RECIPE_CDN_URL!, useApi: process.env.USE_RECIPE_CDN_API === "true" },
    },
    scan: await nextScanContext(base.db),
    defer: (task) => after(task),
    onChanged: (slug) => revalidatePath(`/projects/${slug}`),
  };

  return handler.post(ctx, request, await params);
}
