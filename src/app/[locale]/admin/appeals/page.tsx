import { Suspense } from "react";
import AppealsAdminView from "./AppealsAdminView";

export default function Page() {
  return (
    <Suspense>
      <AppealsAdminView />
    </Suspense>
  );
}
