import { Suspense } from "react";
import NotificationsView from "./NotificationsView";

export default function Page() {
  return (
    <Suspense>
      <NotificationsView />
    </Suspense>
  );
}
