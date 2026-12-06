"use client";

import { useTranslations } from "next-intl";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import CardGrid from "@/components/ui/CardGrid";
import PushPinIcon from "@mui/icons-material/PushPin";
import ProjectCard from "@/components/project/ProjectCard";
import IdeaCard from "@/components/idea/IdeaCard";
import type { PinnedItem } from "@modparks/core/pages/public/profileDetail";

/** プロフィール上部のピン留め一覧。プロジェクトとアイデアを混在表示する。 */
export default function ProfilePinnedSection({ items }: { items: PinnedItem[] }) {
  const t = useTranslations("Profile");
  if (items.length === 0) return null;

  return (
    <Box sx={{ mb: { xs: 4, md: 6 } }}>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2, display: "flex", alignItems: "center", gap: 1, fontSize: { xs: "1.3rem", sm: "1.5rem" } }}>
        <PushPinIcon fontSize="small" color="action" />
        {t("pinned")}
      </Typography>
      <CardGrid gap={2}>
        {items.map((item) =>
          item.kind === "project" ? (
            <ProjectCard key={`project-${item.project.id}`} project={item.project} layout="grid" />
          ) : (
            <IdeaCard key={`idea-${item.idea.id}`} idea={item.idea} />
          )
        )}
      </CardGrid>
    </Box>
  );
}
