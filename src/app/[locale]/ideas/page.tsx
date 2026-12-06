import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { setRequestLocale } from "next-intl/server";
import { seoAlternates } from "@/lib/seo/canonical";
import { getDatabase } from "@/lib/db";
import { listIdeaCards } from "@modparks/core/queries/ideaList";
import { selectPlatforms, selectTags } from "@modparks/core/queries/masterData";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import AdSlot from "@/components/ads/AdSlot";
import IdeasListView from "./IdeasListView";

interface IdeasPageProps {
  params: Promise<{ locale: string }>;
}

/**
 * 検索条件やページ番号の組み合わせで URL が無限に増えるため、
 * canonical は常に絞り込み無しの一覧へ向ける。
 */
export async function generateMetadata({ params }: IdeasPageProps): Promise<Metadata> {
  const { locale } = await params;
  const tIdea = await getTranslations({ locale, namespace: "Idea" });

  return {
    title: tIdea("title"),
    description: tIdea("description"),
    alternates: seoAlternates("/ideas", locale),
  };
}

/**
 * 検索条件なしの一覧を HTML に入れる（検索エンジン向け・初回表示）。検索条件はサーバーで読まず、
 * ブラウザが URL から読んで API で検索する（ページを静的に書き出すため）。
 */
export default async function IdeasPage({ params }: IdeasPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const db = await getDatabase();
  const [initial, availableTags, availablePlatforms] = await Promise.all([
    listIdeaCards(db, new URLSearchParams(), null),
    selectTags(db),
    selectPlatforms(db),
  ]);

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 }, px: { xs: 2, sm: 3 } }}>
      <IdeasListView
        initial={initial}
        availableTags={availableTags}
        availablePlatforms={availablePlatforms}
        ad={
          <Box sx={{ mb: 3, display: { xs: "none", sm: "block" } }}>
            <AdSlot slot="ideas-top" format="horizontal" maxHeight={100} />
          </Box>
        }
      />
    </Container>
  );
}
