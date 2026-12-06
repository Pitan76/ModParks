import { notFound } from "next/navigation";
import { getCollectionById } from "@/lib/queries/collectionDetail";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import CardGrid from "@/components/ui/CardGrid";
import Chip from "@mui/material/Chip";
import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import ProjectCard from "@/components/project/ProjectCard";
import { ListViewerControls } from "@/components/list/viewer/ListViewerParts";
import AddListToCartButton from "@/components/list/AddListToCartButton";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getDatabase } from "@/lib/db";
import { collectionFollows } from "@modparks/core/db/schema";
import { eq, sql } from "drizzle-orm";

interface ListDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
}

export default async function ListDetailPage({ params }: ListDetailPageProps) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  // 閲覧者を渡さないので非公開リストは null になる（ページの HTML を閲覧者で変えないため。以前から作者にも 404 だった）
  const [collection, tCommon, tList] = await Promise.all([
    getCollectionById(id, undefined, locale),
    getTranslations("Common"),
    getTranslations("List"),
  ]);

  if (!collection) {
    notFound();
  }

  const db = await getDatabase();
  const followersData = await db.select({ count: sql<number>`count(*)` }).from(collectionFollows).where(eq(collectionFollows.collectionId, collection.id)).get();
  const followersCount = followersData?.count || 0;

  return (
    <Container maxWidth="lg" sx={{ py: 6 }}>
      <Box sx={{ mb: 6 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 1 }}>
          {collection.iconUrl && (
            <Avatar src={collection.iconUrl} variant="rounded" sx={{ width: 64, height: 64, mr: 1, boxShadow: 1 }} />
          )}
          <Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <Typography variant="h3" sx={{ fontWeight: 800 }}>
                {collection.name}
              </Typography>
              <Chip 
                label={tCommon(`visibility.${collection.visibility === "public" || collection.visibility === "unlisted" ? collection.visibility : "private"}`)}
                color={collection.visibility === "public" ? "primary" : "default"}
                size="small"
              />
            </Box>
            <ListViewerControls collection={collection} ownerUsername={collection.author?.username} followersCount={followersCount} />
          </Box>
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 3 }}>
          <Typography variant="body2" color="text.secondary">Created by</Typography>
          <Box 
            component="a" 
            href={`/${locale}/profile/${collection.author?.username}`}
            sx={{ display: 'flex', alignItems: 'center', gap: 1, textDecoration: 'none', color: 'inherit', '&:hover': { textDecoration: 'underline' } }}
          >
            <Avatar src={collection.author?.avatarUrl || ""} sx={{ width: 24, height: 24 }} />
            <Typography variant="body2" sx={{ fontWeight: "bold" }}>
              {collection.author?.displayName || collection.author?.username}
            </Typography>
          </Box>
        </Box>
        {collection.description && (
          <Typography variant="body1" sx={{ whiteSpace: "pre-wrap", color: "text.secondary" }}>
            {collection.description}
          </Typography>
        )}
      </Box>

      {collection.items.length > 0 ? (
        <>
        <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 2 }}>
          <AddListToCartButton
            items={collection.items.map((p) => ({
              id: p.id,
              slug: p.slug,
              title: p.title,
              iconUrl: p.iconUrl,
              type: p.type,
            }))}
          />
        </Box>
        <CardGrid gap={3}>
          {collection.items.map(p => (
            <ProjectCard key={p.id} project={p} layout="grid" />
          ))}
        </CardGrid>
        </>
      ) : (
        <Alert severity="info">
          {tList("emptyProjects")}
        </Alert>
      )}
    </Container>
  );
}
