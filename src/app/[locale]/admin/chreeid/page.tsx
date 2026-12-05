import { Suspense } from "react";
import ChreeIdAdminView from "./ChreeIdAdminView";

export default function Page() {
  return (
    <Suspense>
      <ChreeIdAdminView />
    </Suspense>
  );
}
