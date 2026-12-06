import { Suspense } from "react";
import ImportProjectsView from "./ImportProjectsView";

export default function Page() {
  return (
    <Suspense>
      <ImportProjectsView />
    </Suspense>
  );
}
