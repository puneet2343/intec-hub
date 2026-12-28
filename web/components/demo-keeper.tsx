"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { readCopy, writeCopy } from "@/lib/demo-copy";

/** Keeps the demo data of this visitor in the browser. Looks after every change and every new page, a moment later so it never slows down the work. */
export function DemoKeeper({ id, revision }: { id: string; revision: number }) {
  const path = usePathname();
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const have = (await readCopy(id))?.revision ?? -1;
        const response = await fetch(`/demo/data?have=${have}`);
        if (response.status === 200) await writeCopy(id, { revision: Number(response.headers.get("X-Demo-Rev")), data: await response.arrayBuffer() });
      } catch { /* a private window without storage: the demo still works, but only as long as the server remembers it */ }
    }, 700);
    return () => clearTimeout(timer);
  }, [id, revision, path]);
  return null;
}
