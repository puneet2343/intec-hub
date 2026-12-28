import { Suspense } from "react";
import { DemoKeeper } from "@/components/demo-keeper";
import { Shell } from "@/components/shell";
import { get, getMe } from "@/lib/api";
import { DEMO, getVisitor } from "@/lib/demo";
import type { Notification } from "@/lib/types";

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <div className="adm adm-root adm-classic min-h-dvh w-full">
      <div className="adm-canvas lg:hidden" aria-hidden="true" />
      <a href="#main" className="sr-only z-[300] rounded-lg bg-primary px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <Suspense fallback={<div className="lg-chrome fixed inset-y-0 left-0 z-40 w-[248px] border-r max-lg:hidden xl:w-[256px]" />}>
        <SignedIn />
      </Suspense>
      <main id="main" tabIndex={-1} className="adm-main min-w-0 outline-none lg:ml-[248px] lg:min-h-dvh xl:ml-[256px] print:!m-0">{children}</main>
    </div>
  );
}

async function SignedIn() {
  const [user, notices] = await Promise.all([getMe(), get<Notification[]>("/notices")]);
  const visitor = DEMO ? await getVisitor() : null;
  return <><Shell user={user} notices={notices} />{visitor && <DemoKeeper {...visitor} />}</>;
}
