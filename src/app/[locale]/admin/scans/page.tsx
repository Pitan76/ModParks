import { Suspense } from "react";
import ScansView from "./ScansView";

export default function Page() {
  return (
    <Suspense>
      <ScansView />
    </Suspense>
  );
}
