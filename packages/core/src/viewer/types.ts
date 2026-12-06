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
  /** バージョンのページで、編集できる閲覧者にだけ返すスキャンの検出内容（他の閲覧者には null） */
  scanFindings: string | null;
  /**
   * プロジェクトの最終更新（ミリ秒）。書き出した HTML より新しければ、ブラウザが本文を取り直す。
   * 取れるまでの既定値では null（比べない）
   */
  updatedAt: number | null;
};

export const ANONYMOUS_PROJECT_VIEWER: ProjectViewer = {
  userId: null, isOwner: false, canEdit: false, isFavorited: false, isSubscribed: false, defaultCommentBodyFormat: "markdown", scanFindings: null, updatedAt: null,
};

/** アイデアのページのうち、閲覧者によって変わる部分（ProjectViewer と同じ理由でブラウザが後から取る） */
export type IdeaViewer = {
  userId: string | null;
  /** 作者か管理者（編集・状態の変更・コメントの削除ができる） */
  canManage: boolean;
  isLiked: boolean;
  defaultCommentBodyFormat: "markdown" | "plaintext" | "pukiwiki";
  /** アイデアの最終更新（ミリ秒）。ProjectViewer.updatedAt と同じ用途 */
  updatedAt: number | null;
};

export const ANONYMOUS_IDEA_VIEWER: IdeaViewer = { userId: null, canManage: false, isLiked: false, defaultCommentBodyFormat: "markdown", updatedAt: null };

/** リストのページのうち、閲覧者によって変わる部分 */
export type ListViewer = {
  userId: string | null;
  isOwner: boolean;
  isFollowing: boolean;
  /** リストの最終更新（ミリ秒。項目の増減を含む）。ProjectViewer.updatedAt と同じ用途 */
  updatedAt: number | null;
};

export const ANONYMOUS_LIST_VIEWER: ListViewer = { userId: null, isOwner: false, isFollowing: false, updatedAt: null };

/** プロフィールのページのうち、閲覧者によって変わる部分 */
export type ProfileViewer = { userId: string | null; isOwner: boolean; isFollowing: boolean; isSubscribed: boolean };

export const ANONYMOUS_PROFILE_VIEWER: ProfileViewer = { userId: null, isOwner: false, isFollowing: false, isSubscribed: false };
