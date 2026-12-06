import { Suspense } from "react";
import NewVersionView from "./NewVersionView";

export default function Page() {
  return (
    <Suspense>
      <NewVersionView />
    </Suspense>
  );
}
