"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";
import type { getProfileOwnerExtras } from "@modparks/core/profile/ownerExtras";
import { useAppData } from "@/lib/http/useAppData";
import PageLoading from "@/components/ui/PageLoading";
import CardGrid from "@/components/ui/CardGrid";
import ProjectCardList from "@/components/project/ProjectCardList";
import IdeaCardList from "@/components/idea/IdeaCardList";
import CollectionCard from "@/components/list/CollectionCard";
import IdeasVisibilityToggle from "@/app/[locale]/profile/[username]/IdeasVisibilityToggle";
import { useProfileViewer } from "./ProfileViewer";

type Extras = Awaited<ReturnType<typeof getProfileOwnerExtras>>;

/**
 * 本人がプロフィールを見たときだけ出す、下書き・非公開の節。公開分の一覧（ページの HTML）は動かさず、
 * 未公開分をこの節に足す。本人と分かるまでは何も取りに行かない（他の閲覧者に通信を増やさないため）。
 */
export default function ProfileOwnerExtras({ showIdeas }: { showIdeas: boolean }) {
  const { isOwner } = useProfileViewer();
  if (!isOwner) return null;
  return <OwnerExtrasBody showIdeas={showIdeas} />;
}

function OwnerExtrasBody({ showIdeas }: { showIdeas: boolean }) {
  const t = useTranslations("Profile");
  const locale = useLocale();
  const state = useAppData<Extras>(`/api/app/profile/owner-extras?locale=${encodeURIComponent(locale)}`);
  return (
    // 届くまでも節の枠を先に出し、下の内容がずれないようにする
    <Box sx={{ mt: 4, p: { xs: 2, sm: 3 }, border: "1px solid", borderColor: "divider", borderRadius: 2 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>{t("ownerExtras.title")}</Typography>
        {/* アイデア欄を非表示にしていると公開側に欄が無いので、切り替えはここに置く */}
        <IdeasVisibilityToggle initial={showIdeas} />
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t("ownerExtras.description")}</Typography>
      {state.status === "loading" && <PageLoading />}
      {state.status === "error" && <Alert severity="error">{t("error")}</Alert>}
      {state.status === "ready" && <ExtrasLists extras={state.data} />}
    </Box>
  );
}

function ExtrasLists({ extras }: { extras: Extras }) {
  const t = useTranslations("Profile");
  if (extras.projects.length + extras.ideas.length + extras.lists.length === 0) {
    return <Typography color="text.secondary">{t("ownerExtras.empty")}</Typography>;
  }
  return (
    <>
      {extras.projects.length > 0 && (
        <ProjectCardList projects={extras.projects} storageKey="profileOwnerProjectsLayout" defaultLayout="grid"
          headerLeft={<Typography variant="h6" sx={{ fontWeight: 700 }}>{t("projects")}</Typography>} />
      )}
      {extras.ideas.length > 0 && (
        <Box sx={{ mt: 3 }}>
          <IdeaCardList ideas={extras.ideas} headerLeft={<Typography variant="h6" sx={{ fontWeight: 700 }}>{t("ideas")}</Typography>} />
        </Box>
      )}
      {extras.lists.length > 0 && (
        <Box sx={{ mt: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>{t("lists")}</Typography>
          <CardGrid gap={2}>{extras.lists.map((c) => <CollectionCard key={c.id} collection={c} />)}</CardGrid>
        </Box>
      )}
    </>
  );
}
