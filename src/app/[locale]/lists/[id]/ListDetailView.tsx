"use client";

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
import { Link } from "@/lib/i18n/routing";
import { useTranslations } from "next-intl";
import type { ListDetailData } from "@modparks/core/pages/public/listDetail";
import type { ViewerFreshness } from "@/components/viewer/useViewerValue";

/** リスト詳細ページの本文。ビルド時のデータでも、HTML の無いページで API から取ったデータでも同じ見た目で描く */
export default function ListDetailView({ data, freshness }: {
  data: ListDetailData;
  /** 書き出した HTML から描くときだけ渡す（ListDetailLive） */
  freshness?: ViewerFreshness;
}) {
  const tCommon = useTranslations("Common");
  const tList = useTranslations("List");
  const { collection, followersCount } = data;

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
            <ListViewerControls collection={collection} ownerUsername={collection.author?.username} followersCount={followersCount} freshness={freshness} />
          </Box>
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 3 }}>
          <Typography variant="body2" color="text.secondary">{tList("createdBy")}</Typography>
          <Link href={`/profile/${collection.author?.username}`} prefetch={false} style={{ textDecoration: "none", color: "inherit" }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, "&:hover": { textDecoration: "underline" } }}>
              <Avatar src={collection.author?.avatarUrl || ""} sx={{ width: 24, height: 24 }} />
              <Typography variant="body2" sx={{ fontWeight: "bold" }}>
                {collection.author?.displayName || collection.author?.username}
              </Typography>
            </Box>
          </Link>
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
