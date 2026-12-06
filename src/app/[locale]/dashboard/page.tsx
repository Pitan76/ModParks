import { Suspense } from "react";
import DashboardView from "./DashboardView";

export default function Page() {
  return (
    <Suspense>
      <DashboardView />
    </Suspense>
  );
}
