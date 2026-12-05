import { Suspense } from "react";
import RuntimeAdminView from "./RuntimeAdminView";

export default function Page() {
  return (
    <Suspense>
      <RuntimeAdminView />
    </Suspense>
  );
}
