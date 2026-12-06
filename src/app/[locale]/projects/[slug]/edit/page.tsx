import { Suspense } from "react";
import ProjectEditView from "./ProjectEditView";

/** 空の画面だけを書き出す。どの slug も Worker がここへ振り分け、画面は URL から slug を読む */
export function generateStaticParams() {
  return [{ slug: "_" }];
}

export default function Page() {
  return (
    <Suspense>
      <ProjectEditView />
    </Suspense>
  );
}
