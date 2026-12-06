"use client";

import { useTranslations } from "next-intl";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import DownloadIcon from "@mui/icons-material/Download";
import FolderIcon from "@mui/icons-material/Folder";
import FavoriteIcon from "@mui/icons-material/Favorite";
import CommentIcon from "@mui/icons-material/Comment";

function StatCard({
  title,
  value,
  icon,
  gradient,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
  gradient: string;
}) {
  return (
    // 数値の大きさをカードの幅に合わせるため、カード自身をコンテナにする
    <Card sx={{ height: "100%", background: gradient, color: "white", borderRadius: 3, border: "none", containerType: "inline-size" }}>
      <CardContent sx={{ position: "relative", overflow: "hidden", p: { xs: 2, sm: 3 }, height: "100%" }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            mb: { xs: 1, sm: 2 },
            position: "relative",
            zIndex: 1,
          }}
        >
          <Typography
            variant="subtitle2"
            sx={{
              fontWeight: 700,
              textTransform: "uppercase",
              opacity: 0.9,
              letterSpacing: 0.5,
              fontSize: { xs: "0.7rem", sm: "0.875rem" },
              lineHeight: 1.3,
            }}
          >
            {title}
          </Typography>
        </Box>
        <Typography
          variant="h3"
          sx={{
            fontWeight: 800,
            position: "relative",
            zIndex: 1,
            fontSize: "clamp(1.5rem, 14cqi, 3rem)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {value.toLocaleString()}
        </Typography>
        <Box sx={{ position: "absolute", right: -10, bottom: -15, opacity: 0.15, transform: "scale(3)", zIndex: 0 }}>
          {icon}
        </Box>
      </CardContent>
    </Card>
  );
}

/** 4 枚を横に並べても数値とラベルが詰まらない本文の幅(px) */
const FOUR_COLUMN_MIN_WIDTH = 880;

type Props = {
  totalProjects: number;
  totalDownloads: number;
  favorites: number;
  comments: number;
};

export default function StatsGrid({ totalProjects, totalDownloads, favorites, comments }: Props) {
  const t = useTranslations("Dashboard");
  const cards = [
    { title: t("stats.projects"), value: totalProjects, icon: <FolderIcon />, gradient: "linear-gradient(135deg, #1976d2 0%, #0d47a1 100%)" },
    { title: t("stats.downloads"), value: totalDownloads, icon: <DownloadIcon />, gradient: "linear-gradient(135deg, #2e7d32 0%, #1b5e20 100%)" },
    { title: t("stats.favorites"), value: favorites, icon: <FavoriteIcon />, gradient: "linear-gradient(135deg, #d32f2f 0%, #b71c1c 100%)" },
    { title: t("stats.comments"), value: comments, icon: <CommentIcon />, gradient: "linear-gradient(135deg, #ed6c02 0%, #e65100 100%)" },
  ];

  return (
    // 左のナビゲーションの開閉で本文の幅が変わるため、画面幅ではなく本文の幅で列数を決める。
    // 3 列にすると 1 枚だけ次の行に余るので、2 列から 4 列へ一気に切り替える
    <Box sx={{ containerType: "inline-size", mb: { xs: 4, md: 6 } }}>
      <Box
        sx={{
          display: "grid",
          gap: { xs: 2, sm: 3 },
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          [`@container (min-width: ${FOUR_COLUMN_MIN_WIDTH}px)`]: { gridTemplateColumns: "repeat(4, minmax(0, 1fr))" },
        }}
      >
        {cards.map((c) => <StatCard key={c.title} {...c} />)}
      </Box>
    </Box>
  );
}
