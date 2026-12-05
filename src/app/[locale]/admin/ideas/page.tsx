import { Suspense } from "react";
import IdeasAdminView from "./IdeasAdminView";

export default function Page() {
  return (
    <Suspense>
      <IdeasAdminView />
    </Suspense>
  );
}
