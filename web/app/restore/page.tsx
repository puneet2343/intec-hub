import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { getVisitor } from "@/lib/demo";
import { RestoreDemo } from "./restore-demo";

export const metadata: Metadata = { title: "One moment" };

/** Only in the online demo: brings the data of a visitor from the browser back to the server. */
export default function Page({ searchParams }: PageProps<"/restore">) {
  return (
    <main className="adm adm-classic grid min-h-dvh place-items-center p-4">
      <Suspense fallback={<p className="flex items-center gap-2 text-[14px] text-gray-500"><Spinner />One moment</p>}><Restore searchParams={searchParams} /></Suspense>
    </main>
  );
}

async function Restore({ searchParams }: Pick<PageProps<"/restore">, "searchParams">) {
  const [{ back, again }, visitor] = await Promise.all([searchParams, getVisitor()]);
  return <RestoreDemo id={visitor?.id ?? null} back={typeof back === "string" && isOwnPath(back) ? back : "/"} again={again === "1"} />;
}

/** Only a page of this site, never an address of somebody else. */
const isOwnPath = (path: string) => { try { return path.startsWith("/") && new URL(path, "http://own.site").origin === "http://own.site"; } catch { return false; } };
