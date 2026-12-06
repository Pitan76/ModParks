import { Suspense } from "react";
import ReportsView from "./ReportsView";

export default function Page() {
  return (
    <Suspense>
      <ReportsView />
    </Suspense>
  );
}
