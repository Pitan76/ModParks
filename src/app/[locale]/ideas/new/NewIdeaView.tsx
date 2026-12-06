"use client";

import NewIdeaForm from "@/components/idea/NewIdeaForm";
import UserPageData from "@/components/pages/UserPageData";

/** 表示データはブラウザが API から取る（ページは静的に書き出す） */
export default function NewIdeaView() {
  return (
    <UserPageData page="newIdea">
      {(d) => (
        <NewIdeaForm defaultVisibility={d.defaultVisibility} defaultBodyFormat={d.defaultBodyFormat}
          availableTags={d.availableTags} availablePlatforms={d.availablePlatforms} />
      )}
    </UserPageData>
  );
}
