"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import type { Option } from "@/lib/types";

/** Whose work is shown. The choice is part of the address. */
export function WhoSelect({ who, people, all = "Whole company" }: { who: string; people: Option[]; all?: string }) {
  const router = useRouter();
  const path = usePathname();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  const change = (value: string) => start(() => { const next = new URLSearchParams(search); next.set("who", value); next.delete("page"); router.push(`${path}?${next}`, { scroll: false }); });
  return (
    <label className="block w-[220px] max-lg:w-full" data-busy={pending ? "" : undefined}><span className="sr-only">Whose work</span>
      <select value={who} disabled={pending} onChange={(e) => change(e.target.value)} className="form-select adm-input"><option value="all">{all}</option>{people.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
    </label>
  );
}
