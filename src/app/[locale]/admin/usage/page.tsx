import { Suspense } from "react";
import UsageAdminView from "./UsageAdminView";

export default function Page() {
  return (
    <Suspense>
      <UsageAdminView />
    </Suspense>
  );
}
