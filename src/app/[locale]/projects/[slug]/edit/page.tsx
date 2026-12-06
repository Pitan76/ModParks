import { Suspense } from "react";
import ProjectEditView from "./ProjectEditView";

export default function Page() {
  return (
    <Suspense>
      <ProjectEditView />
    </Suspense>
  );
}
