"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { cx } from "@/lib/cx";

type Message = { id: number; tone: "success" | "danger"; text: string };
let show: ((tone: Message["tone"], text: string) => void) | undefined;
/** A short message at the edge of the screen. It leaves by itself. */
export const toast = (text: string, tone: Message["tone"] = "success") => show?.(tone, text);

export function Toaster() {
  const [list, setList] = useState<Message[]>([]);
  useEffect(() => {
    let next = 1;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    show = (tone, text) => {
      const id = next++;
      setList((x) => [...x.slice(-2), { id, tone, text }]);
      timers.add(setTimeout(() => setList((x) => x.filter((m) => m.id !== id)), tone === "danger" ? 9000 : 4500));
    };
    return () => { show = undefined; timers.forEach(clearTimeout); };
  }, []);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 top-3 z-[250] flex flex-col items-center gap-2 lg:inset-x-auto lg:right-6 lg:top-6 lg:items-end print:hidden">
      {list.map((x) => (
        <div key={x.id} className={cx("fade-in pointer-events-auto flex w-full max-w-[400px] items-start gap-2.5 rounded-xl border bg-white px-4 py-3 text-[14px] leading-5 text-secondary shadow-[0_12px_40px_rgba(15,23,41,0.18)]", x.tone === "danger" ? "border-red-200" : "border-emerald-200")}>
          {x.tone === "danger" ? <CircleAlert size={18} aria-hidden="true" className="mt-px shrink-0 text-red-600" /> : <CircleCheck size={18} aria-hidden="true" className="mt-px shrink-0 text-emerald-600" />}
          <span className="min-w-0 flex-1">{x.text}</span>
          <button type="button" aria-label="Hide message" onClick={() => setList((l) => l.filter((m) => m.id !== x.id))} className="shrink-0 text-gray-400 hover:text-secondary"><X size={16} aria-hidden="true" /></button>
        </div>
      ))}
    </div>
  );
}
