import { and, eq } from "drizzle-orm";
import type { Account } from "@auth/core/types";
import { accounts } from "@modparks/core/db/schema";
import { issueLinkConflictToken } from "@modparks/core/account/merge/linkConflict";
import type { AuthDeps } from "./deps";

/** 統合の案内を出す画面。言語は付けない（next-intl が利用者の言語へ振り分ける） */
const MERGE_PROMPT_PATH = "/settings/account";

/** 案内の画面へ渡すクエリ名。画面側（LinkConflictDialog）と揃える */
export const LINK_CONFLICT_PARAM = "linkConflict";

/**
 * ログイン中に連携しようとした外部アカウントが、別の利用者に紐付いていたら統合の案内へのリダイレクト先を返す。
 *
 * Auth.js はこの衝突を OAuthAccountNotLinked のエラーにするだけで、利用者は理由も次の手も分からない。
 * 昔その外部アカウントで作ったことを忘れて、別の方法で作り直した人がここに来る。
 * 複数のアカウントを使い分けたい人もいるので、統合は勧めるだけで、するかどうかは画面で選ばせる。
 * @returns 衝突していなければ null
 */
export async function linkConflictRedirect(deps: AuthDeps, account: Account | null | undefined): Promise<string | null> {
  if (!account || (account.type !== "oauth" && account.type !== "oidc")) return null;

  const { sessionUserId } = await deps.request();
  if (!sessionUserId) return null;

  const owner = await deps.db.select({ userId: accounts.userId }).from(accounts)
    .where(and(eq(accounts.provider, account.provider), eq(accounts.providerAccountId, account.providerAccountId))).get();
  if (!owner || owner.userId === sessionUserId) return null;

  const token = await issueLinkConflictToken(deps.authSecret, { currentUserId: sessionUserId, otherUserId: owner.userId });
  return `${MERGE_PROMPT_PATH}?${LINK_CONFLICT_PARAM}=${encodeURIComponent(token)}`;
}
