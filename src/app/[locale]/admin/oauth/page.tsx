import { Suspense } from "react";
import OauthAdminView from "./OauthAdminView";

export default function Page() {
  return (
    <Suspense>
      <OauthAdminView />
    </Suspense>
  );
}
