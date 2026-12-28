import Link from "next/link";
import { Empty, headButton, Panel } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="adm adm-classic grid min-h-dvh place-items-center p-4">
      <Panel className="w-full max-w-[460px]"><Empty title="Nothing here" action={<Link href="/" className={headButton(true)}>Go to the dashboard</Link>}>This page does not exist, or your account may not see it.</Empty></Panel>
    </main>
  );
}
