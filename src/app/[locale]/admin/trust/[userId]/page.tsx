import { Suspense } from "react";
import TrustDetailView from "./TrustDetailView";

/** 空の画面だけを書き出す。どのユーザーも Worker がここへ振り分け、画面は URL から ID を読む */
export function generateStaticParams() {
  return [{ userId: "_" }];
}

export default function Page() {
  return (
    <Suspense>
      <TrustDetailView />
    </Suspense>
  );
}
