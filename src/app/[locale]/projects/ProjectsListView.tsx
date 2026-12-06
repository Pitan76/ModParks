"use client";

import { Suspense, type ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { parseProjectListQuery } from "@modparks/core/queries/projectListParams";
import type { ProjectListPage } from "@modparks/core/queries/projectList";
import type { MasterRow } from "@modparks/core/queries/masterData";
import { useAppData } from "@/lib/http/useAppData";
import ProjectCardList from "@/components/project/ProjectCardList";
import ProjectSearchBar from "@/components/project/ProjectSearchBar";
import PaginationControls from "@/components/ui/PaginationControls";
import PageLoading from "@/components/ui/PageLoading";
import LinkButton from "@/components/ui/LinkButton";

type ListProps = {
  initial: ProjectListPage;
  availableTags: MasterRow[];
  availablePlatforms: MasterRow[];
  ad: ReactNode;
};

/**
 * プロジェクト一覧の本体。ページはビルド時に条件なしの一覧（initial）を持つ。
 * 静的書き出しでは URL のクエリを読む部品は Suspense までブラウザでしか描かれないため、
 * 代替表示（fallback）に条件なしの一覧を描いて、HTML に一覧が入るようにする。
 */
export default function ProjectsListView(props: ListProps) {
  return (
    <Suspense fallback={<ListBody {...props} search="" data={props.initial} />}>
      <SearchAwareList {...props} />
    </Suspense>
  );
}

/**
 * ブラウザは常に API から取り直す。条件なしなら initial を出したまま差し替え（公開直後のものも並ぶように）、
 * 条件付きなら届くまで読み込み中を出す。
 */
function SearchAwareList(props: ListProps) {
  const search = useSearchParams().toString();
  const locale = useLocale();
  const state = useAppData<ProjectListPage>(`/api/app/lists/projects?${search ? `${search}&` : ""}locale=${encodeURIComponent(locale)}`);
  const data = state.status === "ready" ? state.data : search ? null : props.initial;
  return <ListBody {...props} search={search} data={data} />;
}

function ListBody({ availableTags, availablePlatforms, ad, search, data }: ListProps & { search: string; data: ProjectListPage | null }) {
  const { view } = parseProjectListQuery(new URLSearchParams(search));
  return (
    <>
      <ListHeader isMine={view.author === "me"} />
      {ad}
      <ProjectSearchBar key={search}
        initialQ={view.q} initialAuthor={view.author} initialTypes={view.types} initialSort={view.sort}
        initialLoaders={view.loaders} initialMcVersions={view.mcVersions} initialTags={view.tags} initialLicenses={view.licenses}
        initialSearchMode={view.searchMode} initialIncludeDesc={view.includeDesc} initialIncludeTags={view.includeTags}
        initialIncludeAuthor={view.includeAuthor} initialIncludeExtDl={view.includeExtDl}
        availableTags={availableTags} availablePlatforms={availablePlatforms} />
      {data ? <ListResults data={data} /> : <PageLoading />}
    </>
  );
}

function ListHeader({ isMine }: { isMine: boolean }) {
  const t = useTranslations("Project");
  return (
    <Box sx={{ mb: 4, display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "stretch", sm: "center" }, justifyContent: "space-between", gap: 2 }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 800, fontSize: { xs: "1.6rem", sm: "2.125rem" } }} gutterBottom>
          {isMine ? t("myProjects.title") : t("explore.title")}
        </Typography>
        <Typography variant="body1" color="text.secondary">{isMine ? t("myProjects.description") : t("explore.description")}</Typography>
      </Box>
      {isMine && (
        <Box sx={{ display: "flex", gap: 2, flexShrink: 0 }}>
          <LinkButton href="/projects/manage" variant="contained" sx={{ flexShrink: 0, width: { xs: "100%", sm: "auto" }, whiteSpace: "nowrap" }}>
            {t("goToManage")}
          </LinkButton>
        </Box>
      )}
    </Box>
  );
}

function ListResults({ data }: { data: ProjectListPage }) {
  const t = useTranslations("Search");
  const pagination = <PaginationControls totalCount={data.totalCount} currentPage={data.page} currentLimit={data.limit} />;
  return (
    <>
      {data.projects.length > 0 && (
        <PaginationControls totalCount={data.totalCount} currentPage={data.page} currentLimit={data.limit} sx={{ mt: 2, mb: 1 }} />
      )}
      <ProjectCardList
        projects={data.projects}
        storageKey="projectsListLayout"
        headerLeft={<Typography variant="body2" color="text.secondary">{t("results", { count: data.totalCount })}</Typography>}
        emptyContent={<Box sx={{ textAlign: "center", py: 10 }}><Typography variant="h6" color="text.secondary">{t("noResults")}</Typography></Box>}
        footer={data.projects.length > 0 && pagination}
      />
    </>
  );
}
