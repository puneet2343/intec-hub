"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Printer } from "lucide-react";
import { headButton, Spinner } from "@/components/ui";
import type { Option } from "@/lib/types";

export function ReportFilters({ from, to, who, people }: { from: string; to: string; who: string; people: Option[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState({ from, to, who });
  const change = (part: Partial<typeof draft>) => setDraft((x) => ({ ...x, ...part }));
  const wrong = draft.from && draft.to && draft.from > draft.to;
  return (
    <form data-busy={pending ? "" : undefined} onSubmit={(e) => { e.preventDefault(); if (!wrong) start(() => router.push(`/reports?${new URLSearchParams(Object.entries(draft).filter(([, v]) => v))}`, { scroll: false })); }}
      className="mt-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm max-lg:p-3 print:hidden">
      <div className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[1fr_1fr_1.4fr_auto_auto]">
        <label><span className="form-label">From</span><input type="date" required value={draft.from} max={draft.to || undefined} onChange={(e) => change({ from: e.target.value })} className="form-input adm-input" /></label>
        <label><span className="form-label">To</span><input type="date" required value={draft.to} min={draft.from || undefined} onChange={(e) => change({ to: e.target.value })} className="form-input adm-input" /></label>
        <label className="max-lg:col-span-2"><span className="form-label">Consultant</span><select value={draft.who} onChange={(e) => change({ who: e.target.value })} className="form-select adm-input"><option value="">Whole company</option>{people.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <button disabled={pending || !!wrong} className="btn btn-primary h-11">{pending && <Spinner />}Apply Filters</button>
        <button type="button" disabled={pending} onClick={() => start(() => router.push("/reports", { scroll: false }))} className="btn h-11 border-gray-200 bg-white text-gray-500 hover:bg-gray-50 hover:text-secondary">Clear</button>
      </div>
      {wrong && <p role="alert" className="mt-2 text-[13px] text-red-600">The first day must be before the last day.</p>}
    </form>
  );
}

export const PrintButton = () => <button type="button" onClick={() => window.print()} title="Print, or save as PDF" className={headButton()}><Printer size={15} aria-hidden="true" />Print or PDF</button>;
