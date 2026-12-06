"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import { Link } from "@/lib/i18n/routing";
import type { AdminPageData } from "@modparks/core/admin/pages";

type ReportRow = AdminPageData<"reports">["reports"][number];

/** 通報の対象（プロジェクト・アイデア・コメント・ユーザー）の名前と、その場所へのリンク */
export default function ReportTargetInfo({ row }: { row: ReportRow }) {
  const tAdmin = useTranslations("Admin");
  const { report, project, idea, comment, reportedUser } = row;

  if (report.targetType === "project" && project?.id) {
    return <TargetLine text={tAdmin("reports.project", { name: project.name })} href={`/projects/${project.slug}`} />;
  }
  if (report.targetType === "idea" && idea?.id) {
    return <TargetLine text={tAdmin("reports.idea", { name: idea.name })} href={`/ideas/${idea.id}`} />;
  }
  if (report.targetType === "comment" && comment?.id && comment.content) {
    const postLink = comment.postKind === "project" ? `/projects/${comment.postSlug ?? ""}` : `/ideas/${comment.postId ?? ""}`;
    const displayContent = comment.content.length > 50 ? comment.content.substring(0, 50) + "..." : comment.content;
    return (
      <Box sx={{ mt: 2 }}>
        <TargetLine text={tAdmin("reports.comment", { content: displayContent })} href={postLink} inline />
        <Typography variant="caption" color="text.disabled" sx={{ mt: 0.5, display: "block" }}>
          Parent: {comment.postTitle ?? "Unknown"} ({comment.postKind ?? "Unknown"})
        </Typography>
      </Box>
    );
  }
  if (report.targetType === "user" && reportedUser?.id) {
    const name = reportedUser.displayName ?? reportedUser.username ?? "Unknown";
    return <TargetLine text={tAdmin("reports.user", { name })} href={`/profile/${reportedUser.username}`} />;
  }
  return null;
}

function TargetLine({ text, href, inline }: { text: string; href: string; inline?: boolean }) {
  return (
    <Box sx={{ mt: inline ? 0 : 2, display: "flex", gap: 2, alignItems: "center" }}>
      <Typography variant="body2" color="text.secondary">{text}</Typography>
      <Link href={href} style={{ fontSize: "0.875rem" }}>Link</Link>
    </Box>
  );
}
