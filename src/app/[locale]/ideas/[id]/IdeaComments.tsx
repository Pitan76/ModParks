"use client";

import { useTranslations } from "next-intl";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import IdeaCommentForm from "@/components/idea/IdeaCommentForm";
import IdeaCommentItem from "@/components/idea/IdeaCommentItem";
import type { IdeaDetail } from "@modparks/core/pages/public/ideaDetail";
import { useIdeaViewer } from "@/components/idea/viewer/IdeaViewer";
import LinkButton from "@/components/ui/LinkButton";

type Props = {
  ideaId: string;
  comments: IdeaDetail["comments"];
  totalCommentThreads: number;
  commentsLimit: number;
};

/** 閲覧者によって変わる部分（投稿欄・編集と削除の可否）は、ブラウザが API から取った値で出し分ける */
export default function IdeaComments({ ideaId, comments, totalCommentThreads, commentsLimit }: Props) {
  const tComment = useTranslations("Comment");
  const { userId, canManage, defaultCommentBodyFormat } = useIdeaViewer();
  const currentUserId = userId ?? undefined;
  const isLoggedIn = !!userId;

  return (
    <Box>
      {isLoggedIn ? (
        <Box sx={{ mb: 4 }}>
          <IdeaCommentForm key={defaultCommentBodyFormat} ideaId={ideaId} commentsCount={totalCommentThreads} defaultCommentBodyFormat={defaultCommentBodyFormat} />
        </Box>
      ) : (
        <>
          <Typography variant="h6" sx={{ fontWeight: 800, mb: 3 }}>
            {tComment("titleWithCount", { count: totalCommentThreads })}
          </Typography>
          <Box sx={{ p: 3, textAlign: "center", bgcolor: "background.paper", borderRadius: 2, border: "1px dashed", borderColor: "divider", mb: 4 }}>
            <Typography color="text.secondary">{tComment("loginPrompt")}</Typography>
          </Box>
        </>
      )}

      <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
        {comments
          .filter((c) => !c.parentId)
          .map((comment) => {
            const isCommentAuthor = currentUserId === comment.authorId;
            return (
              <IdeaCommentItem
                key={comment.id}
                id={comment.id}
                ideaId={ideaId}
                content={comment.content}
                contentFormat={comment.contentFormat}
                createdAt={comment.createdAt}
                updatedAt={comment.updatedAt}
                authorName={comment.authorName}
                authorAvatar={comment.authorAvatar}
                authorUsername={comment.authorUsername}
                canEdit={isCommentAuthor}
                canDelete={isCommentAuthor || canManage}
                isLoggedIn={isLoggedIn}
                replies={comments
                  .filter((r) => r.parentId === comment.id)
                  .map((r) => ({
                    id: r.id,
                    content: r.content,
                    contentFormat: r.contentFormat,
                    createdAt: r.createdAt,
                    updatedAt: r.updatedAt,
                    authorName: r.authorName,
                    authorAvatar: r.authorAvatar,
                    authorUsername: r.authorUsername,
                    canEdit: currentUserId === r.authorId,
                    canDelete: currentUserId === r.authorId || canManage,
                  }))}
              />
            );
          })}
        {comments.length === 0 && <Typography color="text.secondary">{tComment("empty")}</Typography>}
      </Box>

      {commentsLimit < totalCommentThreads && (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
          <LinkButton href={`/ideas/${ideaId}?commentsLimit=${commentsLimit + 20}`} variant="outlined">
            {tComment("loadMore")}
          </LinkButton>
        </Box>
      )}
    </Box>
  );
}
