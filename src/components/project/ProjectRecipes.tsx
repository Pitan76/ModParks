"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import type { ProjectRecipesResult } from "@modparks/core/pages/public/projectRecipes";
import { useAppData } from "@/lib/http/useAppData";
import PageLoading from "@/components/ui/PageLoading";
import ProjectRecipesGrid from "./ProjectRecipesGrid";

/** プロジェクトのレシピ一覧。レシピ CDN の内容はビルド後も変わるため、表示するときに API から取る */
export default function ProjectRecipes({ projectSlug, locale }: { projectSlug: string; locale: string }) {
  const t = useTranslations("Project");
  const state = useAppData<ProjectRecipesResult>(`/api/app/public/recipes/${encodeURIComponent(projectSlug)}?locale=${locale}`);

  if (state.status === "loading") return <PageLoading />;
  if (state.status === "error" || state.data.status !== "ok") return <RecipesMessage text={t("recipesUnavailable")} color="error" />;

  const { recipes, crop, openUrl } = state.data.data;
  if (recipes.length === 0) return <RecipesMessage text={t("noRecipes")} color="text.secondary" />;

  return (
    <ProjectRecipesGrid
      recipes={recipes}
      crop={crop}
      openUrl={openUrl}
      labels={{
        search: t("searchRecipes"),
        noMatch: t("noRecipeMatch"),
        showMore: t("showMore"),
        openInRecipeSite: t("openInRecipeSite"),
      }}
    />
  );
}

function RecipesMessage({ text, color }: { text: string; color: string }) {
  return (
    <Box sx={{ p: 4, textAlign: "center" }}>
      <Typography color={color}>{text}</Typography>
    </Box>
  );
}
