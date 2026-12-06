"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 書き出した HTML がビルド後に古くなったときの知らせ。HTML から描いたページだけが渡す。
 * 再ビルドは検索エンジン向けにまとめて行うので、閲覧者にはここで最新を見せる。
 */
export type ViewerFreshness = {
  /** HTML に入っている更新日時（ミリ秒）。比べないページ（プロフィール）は省く */
  builtAt?: number;
  /** API の更新日時の方が新しい */
  onOutdated?: () => void;
  /** 削除・非公開化・退会で見られなくなった（API が 404） */
  onGone: () => void;
};

/**
 * 閲覧者によって変わる値を表示後に API から取る。取れるまでと、404 以外の失敗では anonymous を使う
 * （未ログインの閲覧者には最初から正しい表示になる）。
 * @param adjust 取れた値に、ブラウザにしか無い情報（Cookie のお気に入りなど）を足す
 */
/** 更新日時を返す閲覧者の値（プロジェクト・アイデア・リスト）。プロフィールは返さない */
type MaybeUpdated = { updatedAt?: number | null };

export function useViewerValue<T extends object>(
  url: string, anonymous: T, freshness?: ViewerFreshness, adjust?: (value: T) => T,
): T {
  const [viewer, setViewer] = useState<T>(anonymous);
  // 知らせと補正の関数が描画ごとに変わっても取り直さない
  const callbacks = useRef({ freshness, adjust });
  useEffect(() => { callbacks.current = { freshness, adjust }; });

  useEffect(() => {
    let active = true;
    fetch(url, { cache: "no-store" }).then(async (res) => {
      if (!active) return;
      const { freshness: f, adjust: fix } = callbacks.current;
      if (res.status === 404) return f?.onGone();
      if (!res.ok) return;
      const value = (await res.json()) as T;
      if (!active) return;
      setViewer(fix ? fix(value) : value);
      const { updatedAt } = value as MaybeUpdated;
      if (f?.builtAt !== undefined && updatedAt != null && updatedAt > f.builtAt) f.onOutdated?.();
    }).catch(() => {});
    return () => { active = false; };
  }, [url]);

  return viewer;
}
