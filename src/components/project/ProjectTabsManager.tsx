"use client";

import { useState } from "react";
import type { ReactNode, SyntheticEvent } from "react";
import Box from "@mui/material/Box";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { useRouter, usePathname } from "@/lib/i18n/routing";
import { useLocationSearch } from "@/lib/hooks/useLocationSearch";
import { useTranslations } from "next-intl";

export type ProjectTabsManagerProps = {
  descriptionContent: ReactNode;
  filesContent: ReactNode;
  dependenciesContent: ReactNode;
  recipesContent?: ReactNode;
  mediaContent?: ReactNode;
  manageHref: string;
  canEdit: boolean;
  recipesEnabled?: boolean;
  issueTrackerUrl?: string | null;
};

const TAB_DESCRIPTION = 0;
const TAB_FILES = 1;
const TAB_DEPENDENCIES = 2;
const TAB_RECIPES = 3;
const TAB_MEDIA = 4;
const TAB_MANAGE = 5;
const TAB_ISSUES = 6;

const getTabFromParam = (param: string | null, recipesEnabled?: boolean, mediaEnabled?: boolean): number => {
  if (param === "files") return TAB_FILES;
  if (param === "dependencies") return TAB_DEPENDENCIES;
  if (param === "recipes" && recipesEnabled) return TAB_RECIPES;
  if (param === "media" && mediaEnabled) return TAB_MEDIA;
  return TAB_DESCRIPTION;
};

/**
 * プロジェクト詳細ページの主要タブ（説明、ファイル一覧、依存関係、レシピ一覧、メディア一覧、管理機能、課題管理）の切り替えを管理するクライアントコンポーネント。
 */
const ProjectTabsManager = ({
  descriptionContent,
  filesContent,
  dependenciesContent,
  recipesContent,
  mediaContent,
  manageHref,
  canEdit,
  recipesEnabled,
  issueTrackerUrl,
}: ProjectTabsManagerProps) => {
  const t = useTranslations("Project");
  const router = useRouter();
  const searchParams = useLocationSearch();
  const pathname = usePathname();
  
  const hasMedia = !!mediaContent;
  const tabParam = searchParams.get("tab");
  // 押されたタブを優先し、未操作なら URL の ?tab に従う（HTML 生成時は説明タブ）
  const [picked, setPicked] = useState<number | null>(null);
  // レシピは開くまで API から取らない。一度開いたら検索の入力などを保つため残す
  const [recipesOpened, setRecipesOpened] = useState(false);
  const tab = picked ?? getTabFromParam(tabParam, recipesEnabled, hasMedia);

  const handleTabChange = (_event: SyntheticEvent, newValue: number) => {
    if (newValue === TAB_MANAGE) {
      router.push(manageHref);
      return;
    }

    if (newValue === TAB_ISSUES) {
      if (issueTrackerUrl) {
        window.open(issueTrackerUrl, "_blank", "noopener,noreferrer");
      }
      return;
    }
    
    if (tab === TAB_RECIPES || newValue === TAB_RECIPES) setRecipesOpened(true);
    setPicked(newValue);

    const params = new URLSearchParams(window.location.search);
    if (newValue === TAB_FILES) params.set("tab", "files");
    else if (newValue === TAB_DEPENDENCIES) params.set("tab", "dependencies");
    else if (newValue === TAB_RECIPES) params.set("tab", "recipes");
    else if (newValue === TAB_MEDIA) params.set("tab", "media");
    else params.delete("tab");
    
    const newQuery = params.toString();
    const newUrl = newQuery ? `?${newQuery}` : pathname;
    
    window.history.replaceState(null, '', newUrl);
  };

  return (
    <Box sx={{ width: "100%", overflow: "hidden" }}>
      <Box sx={{ borderBottom: 1, borderColor: "divider", mb: 2, maxWidth: "100%" }}>
        <Tabs 
          value={tab} 
          onChange={handleTabChange}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{
            maxWidth: { xs: 'calc(100vw - 32px)', sm: '100%' },
            '& .MuiTab-root': {
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }
          }}
        >
          <Tab label={t("tabs.description")} value={TAB_DESCRIPTION} />
          <Tab label={t("tabs.files")} value={TAB_FILES} />
          <Tab label={t("tabs.dependencies")} value={TAB_DEPENDENCIES} />
          {recipesEnabled && <Tab label={t("tabs.recipes")} value={TAB_RECIPES} />}
          {hasMedia && <Tab label={t("tabs.media")} value={TAB_MEDIA} />}
          {issueTrackerUrl && (
            <Tab 
              label={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  {t("tabs.issues")}
                  <OpenInNewIcon sx={{ fontSize: '1rem' }} />
                </Box>
              }
              value={TAB_ISSUES}
            />
          )}
          {canEdit && (
            <Tab 
              label={t("tabs.manage")} 
              value={TAB_MANAGE}
            />
          )}
        </Tabs>
      </Box>

      {/* レシピ以外の全タブを常時マウントし表示だけ切替 */}
      <Box sx={{ display: tab === TAB_DESCRIPTION ? "block" : "none" }}>{descriptionContent}</Box>
      <Box sx={{ display: tab === TAB_FILES ? "block" : "none" }}>{filesContent}</Box>
      <Box sx={{ display: tab === TAB_DEPENDENCIES ? "block" : "none" }}>{dependenciesContent}</Box>
      {recipesEnabled && (recipesOpened || tab === TAB_RECIPES) && <Box sx={{ display: tab === TAB_RECIPES ? "block" : "none" }}>{recipesContent}</Box>}
      {hasMedia && <Box sx={{ display: tab === TAB_MEDIA ? "block" : "none" }}>{mediaContent}</Box>}
    </Box>
  );
};

export default ProjectTabsManager;
