import Link from "next/link";
import { Empty, headButton, Panel, Screen } from "@/components/ui";

export default function NotFound() {
  return (
    <Screen title="Not found">
      <div className="mt-5 max-lg:mt-0">
        <Panel><Empty title="Nothing here" action={<Link href="/" className={headButton(true)}>Go to the dashboard</Link>}>This page does not exist, or your account may not see it.</Empty></Panel>
      </div>
    </Screen>
  );
}
