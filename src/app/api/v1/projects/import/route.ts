import { nextAuthedApiContext } from "@/lib/http/apiContext";
import * as handler from "@modparks/core/api/v1/projectImport";

/** 本体は core にあり、modparks-api からも同じものを呼んでいる */
export async function GET(request: Request) {
  return handler.get({ ...(await nextAuthedApiContext()), curseforgeApiKey: process.env.CURSEFORGE_FOR_STUDIOS_API_KEY }, request);
}
