"use client";

import { Suspense, type ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { parseIdeaListQuery } from "@modparks/core/queries/ideaListParams";
import type { IdeaListPage } from "@modparks/core/queries/ideaList";
import type { MasterRow } from "@modparks/core/queries/masterData";
import { useAppData } from "@/lib/http/useAppData";
import IdeaCardList from "@/components/idea/IdeaCardList";
import IdeaSearchBar from "@/components/idea/IdeaSearchBar";
import PaginationControls from "@/components/ui/PaginationControls";
import PageLoading from "@/components/ui/PageLoading";
import LinkButton from "@/components/ui/LinkButton";

type ListProps = { initial: IdeaListPage; availableTags: MasterRow[]; availablePlatforms: MasterRow[]; ad: ReactNode };

/**
 * アイデア一覧の本体。扱いはプロジェクト一覧（ProjectsListView）と同じで、
 * Suspense の代替表示に条件なしの一覧を描き、HTML に一覧が入るようにする。
 */
export default function IdeasListView(props: ListProps) {
  return (
    <Suspense fallback={<ListBody {...props} search="" data={props.initial} />}>
      <SearchAwareList {...props} />
    </Suspense>
  );
}

function SearchAwareList(props: ListProps) {
  const search = useSearchParams().toString();
  const state = useAppData<IdeaListPage>(`/api/app/lists/ideas${search ? `?${search}` : ""}`);
  const data = state.status === "ready" ? state.data : search ? null : props.initial;
  return <ListBody {...props} search={search} data={data} />;
}

function ListBody({ availableTags, availablePlatforms, ad, search, data }: ListProps & { search: string; data: IdeaListPage | null }) {
  const { view, hasFilters } = parseIdeaListQuery(new URLSearchParams(search));
  return (
    <>
      <ListHeader />
      {ad}
      <IdeaSearchBar key={search} initialQ={view.q} initialStatuses={view.statuses} initialSort={view.sort}
        initialLoaders={view.loaders} initialMcVersions={view.mcVersions} initialTags={view.tags}
        availableTags={availableTags} availablePlatforms={availablePlatforms} />
      {data ? <ListResults data={data} hasFilters={hasFilters} /> : <PageLoading />}
    </>
  );
}

/** 管理への入口はログイン中だけ出す（セッションはブラウザで確かめる） */
function ListHeader() {
  const t = useTranslations("Idea");
  const { status } = useSession();
  return (
    <Box sx={{ mb: 4, display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "stretch", sm: "center" }, justifyContent: "space-between", gap: 2 }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 800, fontSize: { xs: "1.6rem", sm: "2.125rem" } }} gutterBottom>{t("title")}</Typography>
        <Typography variant="body1" color="text.secondary">{t("description")}</Typography>
      </Box>
      <Box sx={{ display: "flex", gap: { xs: 1, sm: 2 }, flexShrink: 0, flexWrap: "wrap", width: { xs: "100%", sm: "auto" } }}>
        {status === "authenticated" && (
          <LinkButton href="/ideas/manage" variant="outlined" sx={{ flex: { xs: 1, sm: "none" }, whiteSpace: "nowrap" }}>{t("goToManage")}</LinkButton>
        )}
        <LinkButton href="/ideas/new" variant="contained" startIcon={<AddIcon />} sx={{ flex: { xs: 1, sm: "none" }, whiteSpace: "nowrap" }}>{t("postIdea")}</LinkButton>
      </Box>
    </Box>
  );
}

function ListResults({ data, hasFilters }: { data: IdeaListPage; hasFilters: boolean }) {
  const t = useTranslations("Idea");
  const tSearch = useTranslations("Search");
  return (
    <>
      {data.ideas.length > 0 && <PaginationControls totalCount={data.totalCount} currentPage={data.page} currentLimit={data.limit} sx={{ mt: 2, mb: 1 }} />}
      <IdeaCardList
        ideas={data.ideas}
        headerLeft={<Typography variant="body2" color="text.secondary">{t("results", { count: data.totalCount })}</Typography>}
        emptyContent={
          <Box sx={{ textAlign: "center", py: 10 }}>
            <Typography variant="h6" color="text.secondary" gutterBottom>{hasFilters ? tSearch("noResults") : t("noIdeas")}</Typography>
            <Typography variant="body2" color="text.secondary">{t("postFirstIdea")}</Typography>
          </Box>
        }
        footer={data.ideas.length > 0 && <PaginationControls totalCount={data.totalCount} currentPage={data.page} currentLimit={data.limit} />}
      />
    </>
  );
}
