"use client";

import { useLocationSearch } from "@/lib/hooks/useLocationSearch";
import NewProjectForm from "@/components/project/NewProjectForm";
import UserPageData from "@/components/pages/UserPageData";

/** 表示データはブラウザが API から取る（ページは静的に書き出す）。?ideaId はアイデアから作るときの元 */
export default function NewProjectView() {
  const ideaId = useLocationSearch().get("ideaId") ?? undefined;
  return (
    <UserPageData page="newProject">
      {(d) => (
        <NewProjectForm availableTags={d.availableTags} defaultLicense={d.defaultLicense} defaultBodyFormat={d.defaultBodyFormat}
          ideaId={ideaId} hasModrinthKey={d.hasModrinthKey} hasCurseForgeKey={d.hasCurseForgeKey} />
      )}
    </UserPageData>
  );
}
