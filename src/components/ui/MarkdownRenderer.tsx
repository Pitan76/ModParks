"use client";

import dynamic from "next/dynamic";
import DescriptionSkeleton from "./skeletons/DescriptionSkeleton";

// 静的書き出しではビルド時に描画するので、説明文を HTML に含める（検索エンジン向け）。
// 描画本体のコードは別チャンクに分けたまま遅延ロードする
const MarkdownRendererInner = dynamic(() => import("@/components/ui/MarkdownRendererInner"), {
  loading: () => <DescriptionSkeleton />,
});

type MarkdownRendererProps = {
  content: string;
};

/**
 * マークダウンテキストをHTMLにレンダリングするコンポーネント。
 * 重量級のマークダウンパース処理は別チャンクに分けて遅延ロードする。
 */
const MarkdownRenderer = ({ content }: MarkdownRendererProps) => {
  return <MarkdownRendererInner content={content} />;
};

export default MarkdownRenderer;
