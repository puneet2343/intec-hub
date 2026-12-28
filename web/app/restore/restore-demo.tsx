"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import { DatabaseBackup } from "lucide-react";
import { Button, Empty, headButton, Panel, Spinner } from "@/components/ui";
import { startAgain } from "@/lib/demo-actions";
import { readCopy } from "@/lib/demo-copy";

const KEY = "hub-restores";
/** Counts how often this happened in the last half minute, so two servers can never send a visitor around in circles. */
function tooOften() {
  try {
    const recent = (JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as number[]).filter((x) => x > Date.now() - 30_000);
    sessionStorage.setItem(KEY, JSON.stringify([...recent, Date.now()]));
    return recent.length >= 4;
  } catch { return false; }
}

export function RestoreDemo({ id, back, again }: { id: string | null; back: string; again: boolean }) {
  const [state, setState] = useState<"busy" | "again" | "stuck">("busy");
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const fresh = () => startTransition(() => startAgain());
    void (async () => {
      if (tooOften()) { setState("stuck"); return; }
      const copy = id ? await readCopy(id).catch(() => null) : null;
      if (!copy) { fresh(); return; }
      const response = await fetch("/demo/data", { method: "POST", body: copy.data }).catch(() => null);
      if (response?.status === 400) { fresh(); return; }
      if (!response?.ok) { setState("stuck"); return; }
      if (again) setState("again"); else window.location.replace(back);
    })();
  }, [id, back, again]);

  if (state === "busy") return <p role="status" className="flex items-center gap-2 text-[14px] text-gray-500"><Spinner />Bringing back your demo data</p>;
  return (
    <Panel className="w-full max-w-[460px]">
      {state === "again" ? (
        <Empty icon={<DatabaseBackup size={20} />} title="Your demo data is back" action={<a href={back} className={headButton(true)}>Go back to the page</a>}>The server had restarted, so your last change was not saved. Please do it once more.</Empty>
      ) : (
        <Empty icon={<DatabaseBackup size={20} />} title="The demo is busy" action={<div className="flex justify-center gap-2"><a href={back} className={headButton(true)}>Try again</a><form action={startAgain}><Button type="submit">Start with fresh data</Button></form></div>}>Your demo data is still in this browser. Please try again in a moment.</Empty>
      )}
    </Panel>
  );
}
