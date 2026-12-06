"use client";

import { useLocationSearch } from "@/lib/hooks/useLocationSearch";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { ConsentFormLazy } from "@/components/oauth/ConsentLazy";
import ConsentError from "@/components/oauth/ConsentError";
import UserPageData from "@/components/pages/UserPageData";

/** 表示データはブラウザが API から取る（ページは静的に書き出す）。承認時には要求を検証し直す */
export default function ConsentView() {
  const t = useTranslations("OAuth");
  const rawQuery = useLocationSearch().toString();
  const user = useSession().data?.user;
  const accountName = user?.displayName ?? user?.username ?? user?.name ?? user?.email ?? "";
  return (
    <UserPageData page="oauthConsent">
      {(d) => d.ok
        ? <ConsentFormLazy rawQuery={rawQuery} scopes={d.scopes} accountName={accountName} client={d.client} />
        : <ConsentError title={t("consent.invalidTitle")} description={d.description} />}
    </UserPageData>
  );
}
