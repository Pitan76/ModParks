import { Suspense } from "react";
import ProjectsAdminView from "./ProjectsAdminView";

export default function Page() {
  return (
    <Suspense>
      <ProjectsAdminView />
    </Suspense>
  );
}
