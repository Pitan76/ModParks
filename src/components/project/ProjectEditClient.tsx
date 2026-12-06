"use client";

import { useLocationSearch } from "@/lib/hooks/useLocationSearch";
import { usePathname } from "@/lib/i18n/routing";
import { useTranslations } from "next-intl";
import TabbedPanel from "@/components/ui/TabbedPanel";
import { type ReactNode, useState, useEffect } from "react";
import Box from "@mui/material/Box";
import type { RecipeSettings } from "@modparks/core/recipe/settings";

import dynamic from "next/dynamic";
import CircularProgress from "@mui/material/CircularProgress";

export type ProjectEditClientProps = {
  isOwner: boolean;
  basicInfoForm: ReactNode;
  descriptionForm: ReactNode;
  versionsManager: ReactNode;
  mediaManager: ReactNode;
  membersManager: ReactNode;
  dependenciesManager: ReactNode;
  ownershipTransfer?: ReactNode;
  projectId: string;
  projectSlug: string;
  recipeNamespaces?: string[] | null;
  recipeSettings?: RecipeSettings | null;
  locale: string;
};



const ProjectRecipesManager = dynamic(() => import("@/components/project/ProjectRecipesManager"), {
  ssr: false,
  loading: () => (
    <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
      <CircularProgress />
    </Box>
  ),
});

/** プロジェクト編集画面のタブ切り替えを管理するクライアントコンポーネント */
const ProjectEditClient = ({
  isOwner,
  basicInfoForm,
  descriptionForm,
  versionsManager,
  mediaManager,
  membersManager,
  dependenciesManager,
  ownershipTransfer,
  projectId,
  projectSlug,
  recipeNamespaces,
  recipeSettings,
  locale
}: ProjectEditClientProps) => {
  const tProject = useTranslations("Project");
  const searchParams = useLocationSearch();
  const pathname = usePathname();

  const tabQuery = searchParams?.get("tab");

  const tabs = [
    { id: "info", label: tProject("editTabs.info"), content: basicInfoForm },
    { id: "description", label: tProject("editTabs.description"), content: descriptionForm },
    { id: "files", label: tProject("editTabs.files"), content: versionsManager },
    { id: "media", label: tProject("editTabs.media"), content: mediaManager },
    { id: "members", label: tProject("editTabs.members"), content: membersManager },
    { id: "dependencies", label: tProject("editTabs.dependencies"), content: dependenciesManager },
    {
      id: "recipes",
      label: tProject("editTabs.recipes"),
      content: (
        <ProjectRecipesManager
          projectId={projectId}
          projectSlug={projectSlug}
          recipeNamespaces={recipeNamespaces}
          recipeSettings={recipeSettings}
          locale={locale}
        />
      ),
    },
    { id: "ownership", label: tProject("editTabs.ownership"), content: ownershipTransfer, hidden: !isOwner },
  ];

  const visibleTabs = tabs.filter(t => !t.hidden);
  const initialIndex = visibleTabs.findIndex(t => t.id === tabQuery);
  const targetIndex = initialIndex !== -1 ? initialIndex : 0;

  // タブのインジケーター（見た目）を即座に動かすためのローカルステート
  const [localActiveIndex, setLocalActiveIndex] = useState(targetIndex);

  // URLのクエリパラメータ変更とローカル表示状態の同期
  useEffect(() => {
    setLocalActiveIndex(targetIndex);
  }, [targetIndex]);

  const handleTabChange = (newValue: number) => {
    setLocalActiveIndex(newValue);

    const selectedTab = visibleTabs[newValue];
    if (selectedTab && selectedTab.id) {
      const params = new URLSearchParams(searchParams?.toString() || "");
      params.set("tab", selectedTab.id);

      // タブの中身は全てクライアント側に揃っているので、ここでやることは URL の書き換えだけ。
      // router.replace だと Server Component へのナビゲーションになり、ページの全クエリが
      // 再実行される往復の間じゅうタブが操作不能になっていたため、履歴 API を直接叩く。
      window.history.replaceState(null, "", `${pathname}?${params.toString()}`);
    }
  };

  return <TabbedPanel items={visibleTabs} value={localActiveIndex} onChange={handleTabChange} />;
};

export default ProjectEditClient;
