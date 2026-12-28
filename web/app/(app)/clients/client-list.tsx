"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Eye, Search } from "lucide-react";
import { Avatar, Button, Empty, rowButton } from "@/components/ui";
import { cx } from "@/lib/cx";
import { count, money, shortMoney } from "@/lib/format";
import type { Client } from "@/lib/types";

const columns: { key: "name" | "owner" | "open" | "placements" | "fees"; label: string; right?: boolean }[] = [
  { key: "name", label: "Client" }, { key: "owner", label: "Consultant" }, { key: "open", label: "Open", right: true }, { key: "placements", label: "Placements", right: true }, { key: "fees", label: "Fees", right: true },
];

export function ClientList({ clients }: { clients: Client[] }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: (typeof columns)[number]["key"]; down: boolean }>({ key: "fees", down: true });
  const text = q.trim().toLowerCase();
  const rows = clients.filter((x) => `${x.name} ${x.industry} ${x.owner}`.toLowerCase().includes(text)).sort((a, b) => {
    const [x, y] = [a[sort.key], b[sort.key]];
    return (typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y)) * (sort.down ? -1 : 1);
  });
  const link = (x: Client) => `/clients/${x.id}`;
  return (
    <>
      <div className="mt-5 rounded-xl border border-gray-200 bg-white p-4 shadow-sm max-lg:mt-3 max-lg:p-3">
        <label className="relative block"><span className="sr-only">Search clients</span>
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input type="search" value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} placeholder="Client, industry or consultant" className="form-input adm-input !pl-10" />
        </label>
      </div>
      <section className="mt-5 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm max-lg:mt-3">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3.5 max-lg:hidden"><h2 className="text-[15px] font-semibold text-secondary">Client records</h2><p className="text-[14px] text-gray-500" role="status"><b className="font-semibold text-secondary">{rows.length}</b> of <b className="font-semibold text-secondary">{clients.length}</b></p></div>
        {rows.length === 0 ? <Empty title="No clients found" action={<Button onClick={() => setQ("")}>Clear search</Button>}>Nothing matches “{q.trim()}”.</Empty> : (
          <>
            <div className="overflow-x-auto max-lg:hidden">
              <table className="data-table min-w-[860px]">
                <thead><tr>
                  {columns.map((x) => {
                    const on = sort.key === x.key;
                    const Icon = on && !sort.down ? ArrowUp : ArrowDown;
                    return <th key={x.key} aria-sort={on ? (sort.down ? "descending" : "ascending") : undefined} className={cx(x.right && "!text-right")}><button type="button" onClick={() => setSort({ key: x.key, down: on ? !sort.down : !!x.right })} className="inline-flex items-center gap-1 font-[inherit] uppercase tracking-[inherit] hover:text-primary">{x.label}<Icon size={12} aria-hidden="true" className={on ? "" : "opacity-0"} /></button></th>;
                  })}
                  <th className="!text-right">Actions</th>
                </tr></thead>
                <tbody>
                  {rows.map((x) => (
                    <tr key={x.id}>
                      <td><div className="flex items-center gap-2.5"><Avatar name={x.name} /><div><Link href={link(x)} className="text-[14px] font-semibold text-secondary hover:text-primary">{x.name}</Link><p className="mt-0.5 !text-[13px] !text-gray-500">{x.industry}</p></div></div></td>
                      <td>{x.owner}</td><td className="!text-right tabular-nums">{count(x.open)}</td><td className="!text-right tabular-nums">{count(x.placements)}</td><td className="!text-right font-semibold tabular-nums">{money(x.fees)}</td>
                      <td><span className="flex justify-end"><Link href={link(x)} aria-label={`Open ${x.name}`} title="Open client" className={rowButton}><Eye size={15} aria-hidden="true" /></Link></span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-gray-100 lg:hidden">
              {rows.map((x) => (
                <li key={x.id}><Link href={link(x)} className="flex items-center gap-3 py-3 pl-3.5 pr-2 active:bg-gray-50"><Avatar name={x.name} />
                  <span className="min-w-0 flex-1"><span className="flex justify-between gap-2"><span className="truncate text-[15px] font-semibold text-secondary">{x.name}</span><span className="text-[15px] font-semibold tabular-nums text-secondary">{shortMoney(x.fees)}</span></span><span className="mt-0.5 flex justify-between gap-2 text-[13px] text-gray-500"><span className="truncate">{x.industry} · {x.owner}</span><span className="shrink-0">{count(x.open)} open</span></span></span>
                  <ChevronRight size={18} className="shrink-0 text-gray-300" aria-hidden="true" /></Link></li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
