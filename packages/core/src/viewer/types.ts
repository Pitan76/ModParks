/**
 * プロジェクトのページのうち、閲覧者によって変わる部分。
 * ページの HTML は誰が見ても同じにする（ビルド時に生成するため）ので、この値はブラウザが後から取る。
 */
export type ProjectViewer = {
  userId: string | null;
  isOwner: boolean;
  /** 作者・メンバー・管理者 */
  canEdit: boolean;
  isFavorited: boolean;
  isSubscribed: boolean;
  defaultCommentBodyFormat: "markdown" | "plaintext" | "pukiwiki";
};

export const ANONYMOUS_PROJECT_VIEWER: ProjectViewer = {
  userId: null, isOwner: false, canEdit: false, isFavorited: false, isSubscribed: false, defaultCommentBodyFormat: "markdown",
};
