"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { cx } from "@/lib/cx";
import { headButton } from "./ui";

/** Loads the newest numbers without leaving the page. "every" does the same by itself while the page is visible. */
export function Refresh({ phone, every }: { phone?: boolean; every?: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!every) return;
    const timer = setInterval(() => { if (!document.hidden) router.refresh(); }, every * 1000);
    return () => clearInterval(timer);
  }, [every, router]);
  const label = pending ? "Refreshing" : "Refresh";
  return (
    <button type="button" disabled={pending} aria-label={label} title="Load the newest numbers" onClick={() => start(() => router.refresh())} className={phone ? "adm-icon-btn" : headButton()}>
      <RefreshCw size={phone ? 18 : 15} strokeWidth={2} aria-hidden="true" className={cx(pending && "animate-spin")} />{!phone && label}
    </button>
  );
}
