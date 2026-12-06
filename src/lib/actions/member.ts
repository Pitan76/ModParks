import { getDatabase } from "@/lib/db";
import * as core from "@modparks/core/projects/memberList";

/** 本体は core にある。まだサーバーで描いている公開ページのために、DB の取得だけを補う */
export async function getProjectMembers(projectId: string) {
  return core.getProjectMembers(await getDatabase(), projectId);
}
