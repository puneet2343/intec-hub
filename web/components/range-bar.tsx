"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { cx } from "@/lib/cx";
import { ranges } from "@/lib/ranges";
import { Spinner } from "./ui";

/** Period and consultant. The address holds the choice. */
export function RangeBar({ range, who, people }: { range: string; who: string; people: { value: string; label: string }[] }) {
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const go = (next: { range?: string; who?: string }) => start(() => router.push(`${path}?${new URLSearchParams({ range, who, ...next })}`, { scroll: false }));
  return (
    <div data-busy={pending ? "" : undefined} className="mt-4 flex flex-wrap items-center gap-3 max-lg:mb-3 max-lg:mt-0 print:hidden">
      <div role="radiogroup" aria-label="Period" className="adm-seg max-lg:w-full lg:flex lg:rounded-lg lg:border lg:border-gray-200 lg:bg-white lg:p-1" data-full="">
        {Object.entries(ranges).map(([value, label]) => (
          <button key={value} type="button" role="radio" aria-checked={value === range} disabled={pending} onClick={() => go({ range: value })}
            className={cx("adm-seg-item max-lg:!px-1.5 lg:h-8 lg:rounded-md lg:px-3.5 lg:text-[13px] lg:font-semibold lg:transition-colors", value === range ? "lg:bg-primary lg:text-white" : "lg:text-gray-500 lg:hover:text-primary")}>{label}</button>
        ))}
      </div>
      <label className="max-lg:w-full lg:w-[230px]">
        <span className="sr-only">Consultant</span>
        <select value={who} disabled={pending} onChange={(e) => go({ who: e.target.value })} className="form-select adm-input">{people.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select>
      </label>
      {pending && <span role="status" className="inline-flex items-center gap-2 text-[13px] text-gray-500 max-lg:hidden"><Spinner />Loading</span>}
    </div>
  );
}
