import { Suspense } from "react";
import TrustDetailView from "./TrustDetailView";

export default function Page() {
  return (
    <Suspense>
      <TrustDetailView />
    </Suspense>
  );
}
