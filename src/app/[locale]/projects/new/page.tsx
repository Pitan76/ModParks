import { Suspense } from "react";
import NewProjectView from "./NewProjectView";

export default function Page() {
  return (
    <Suspense>
      <NewProjectView />
    </Suspense>
  );
}
