import { Suspense } from "react";
import LogsAdminView from "./LogsAdminView";

export default function Page() {
  return (
    <Suspense>
      <LogsAdminView />
    </Suspense>
  );
}
