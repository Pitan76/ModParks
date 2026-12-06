import { Suspense } from "react";
import ManageProjectsView from "./ManageProjectsView";

export default function Page() {
  return (
    <Suspense>
      <ManageProjectsView />
    </Suspense>
  );
}
