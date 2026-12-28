"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { Button, Empty, Panel, Screen } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Screen title="Not available">
      <div role="alert" className="mt-5 max-lg:mt-0">
        <Panel>
          <Empty icon={<CloudOff size={20} />} title="This page could not be loaded" action={<Button variant="primary" busy={pending} icon={<RefreshCw size={16} />} onClick={() => start(() => { router.refresh(); reset(); })}>Try again</Button>}>
            The data service did not answer. Nothing was changed. Please try again in a minute.
          </Empty>
        </Panel>
      </div>
    </Screen>
  );
}
