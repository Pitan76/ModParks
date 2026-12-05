import { Suspense } from "react";
import UsersAdminView from "./UsersAdminView";

export default function Page() {
  return (
    <Suspense>
      <UsersAdminView />
    </Suspense>
  );
}
