import { Suspense } from "react";
import TrustView from "./TrustView";

export default function Page() {
  return (
    <Suspense>
      <TrustView />
    </Suspense>
  );
}
