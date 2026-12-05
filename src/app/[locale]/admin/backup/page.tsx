import { Suspense } from "react";
import BackupAdminView from "./BackupAdminView";

export default function Page() {
  return (
    <Suspense>
      <BackupAdminView />
    </Suspense>
  );
}
