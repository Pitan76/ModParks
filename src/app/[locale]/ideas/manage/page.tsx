import { Suspense } from "react";
import ManageIdeasView from "./ManageIdeasView";

export default function Page() {
  return (
    <Suspense>
      <ManageIdeasView />
    </Suspense>
  );
}
