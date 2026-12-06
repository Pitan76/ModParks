import { Suspense } from "react";
import ConfigView from "./ConfigView";

export default function Page() {
  return (
    <Suspense>
      <ConfigView />
    </Suspense>
  );
}
