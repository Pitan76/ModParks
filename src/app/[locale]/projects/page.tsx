import type { Metadata } from "next";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import { seoAlternates } from "@/lib/seo/canonical";
import { setRequestLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";
import AdSlot from "@/components/ads/AdSlot";
import { getDatabase } from "@/lib/db";
import { listProjectCards } from "@modparks/core/queries/projectList";
import { selectPlatforms, selectTags } from "@modparks/core/queries/masterData";
import ProjectsListView from "./ProjectsListView";

interface ProjectsPageProps {
  params: Promise<{ locale: string }>;
}

/**
 * 検索条件やページ番号の組み合わせで URL が無限に増えるため、
 * canonical は常に絞り込み無しの一覧へ向ける。
 */
export async function generateMetadata({ params }: ProjectsPageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Project" });

  return {
    title: t("explore.title"),
    description: t("explore.description"),
    alternates: seoAlternates("/projects", locale),
  };
}

/**
 * 検索条件なしの一覧を HTML に入れる（検索エンジン向け・初回表示）。検索条件はサーバーで読まず、
 * ブラウザが URL から読んで API で検索する（ページを静的に書き出すため）。
 */
export default async function ProjectsPage({ params }: ProjectsPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const db = await getDatabase();
  const [initial, availableTags, availablePlatforms] = await Promise.all([
    listProjectCards(db, new URLSearchParams(), null, locale),
    selectTags(db),
    selectPlatforms(db),
  ]);

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 }, px: { xs: 2, sm: 3 } }}>
      <ProjectsListView
          initial={initial}
          availableTags={availableTags}
          availablePlatforms={availablePlatforms}
          ad={
            <Box sx={{ mb: 3, display: { xs: "none", sm: "block" } }}>
              <AdSlot slot="projects-top" format="horizontal" maxHeight={100} />
            </Box>
          }
      />
    </Container>
  );
}
