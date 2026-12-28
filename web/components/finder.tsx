"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, BriefcaseBusiness, Building2, CalendarClock, CircleCheckBig, FileClock, Handshake, ReceiptText, Search, Star, UserRound } from "lucide-react";
import { cx } from "@/lib/cx";
import { time } from "@/lib/format";
import { linkTo } from "@/lib/nav";
import type { Notification, SearchRow } from "@/lib/types";
import { search } from "@/lib/work";
import { Dialog, DialogHeader } from "./dialog";
import { Empty, Notice, Spinner } from "./ui";

const icons = { Candidate: UserRound, Vacancy: BriefcaseBusiness, Client: Building2 };

/** Finds people, jobs and companies from every page. */
export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Dialog open={open} onClose={onClose} label="Search everything" width={600}><SearchBox onClose={onClose} /></Dialog>;
}

function SearchBox({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<SearchRow[]>([]);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (q.trim().length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      try { const found = await search(q.trim()); if (current) { setRows(found); setAt(0); setState("done"); } } catch { if (current) setState("error"); }
    }, 220);
    return () => { current = false; clearTimeout(timer); };
  }, [q]);
  const short = q.trim().length < 2;
  const type = (value: string) => { setQ(value); setState(value.trim().length < 2 ? "idle" : "busy"); if (value.trim().length < 2) setRows([]); };
  const go = (x: SearchRow) => { onClose(); router.push(linkTo(x.on, x.id)); };
  return (
    <>
      <label className="relative block"><span className="sr-only">Search everything</span>
        <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
        <input data-first="" type="search" value={q} maxLength={80} onChange={(e) => type(e.target.value)} placeholder="Candidate, vacancy, client or contact" className="form-input adm-input !h-12 !pl-11 !text-[16px]"
          role="combobox" aria-expanded={rows.length > 0} aria-controls="found" aria-activedescendant={rows[at] ? `found-${at}` : undefined}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt((x) => Math.max(0, Math.min(rows.length - 1, x + (e.key === "ArrowDown" ? 1 : -1)))); }
            if (e.key === "Enter" && rows[at]) { e.preventDefault(); go(rows[at]); }
          }} />
      </label>
      <div className="mt-3 h-[360px] overflow-y-auto" aria-live="polite">
        {state === "error" ? <Notice>The search did not work. Please try again.</Notice>
          : short ? <Empty icon={<Search size={20} />} title="Search everything">Type at least two letters. Use the arrow keys and Enter to open a result.</Empty>
          : state === "busy" && rows.length === 0 ? <p className="flex items-center justify-center gap-2 py-16 text-[14px] text-gray-500"><Spinner />Searching</p>
          : rows.length === 0 ? <Empty title="Nothing found">Try another name or a shorter word.</Empty> : (
            <ul id="found" role="listbox" aria-label="Results">
              {rows.map((x, i) => { const Icon = icons[x.on]; return (
                <li key={`${x.on}${x.id}`} id={`found-${i}`} role="option" aria-selected={i === at} onMouseEnter={() => setAt(i)} onClick={() => go(x)} className={cx("flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5", i === at && "bg-primary/[0.07]")}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/[0.07] text-primary"><Icon size={17} aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold text-secondary">{x.name}</span><span className="block truncate text-[13px] text-gray-500">{x.text}</span></span>
                  <span className="text-[12px] font-medium text-gray-500">{x.on}</span>
                </li>
              ); })}
            </ul>
          )}
      </div>
    </>
  );
}

const kinds = { Interview: CalendarClock, Result: Star, Task: CircleCheckBig, Offer: Handshake, Contract: FileClock, Invoice: ReceiptText };
const target = (x: Notification) => (x.on && x.onId ? linkTo(x.on, x.onId) : x.kind === "Invoice" ? "/invoices?view=Overdue" : "/tasks");

/** What needs this person now. The list comes from the real work, so it empties itself when the work is done. */
export function NoticesDialog({ open, onClose, items }: { open: boolean; onClose: () => void; items: Notification[] }) {
  return (
    <Dialog open={open} onClose={onClose} label="Notifications" width={480}>
      <DialogHeader icon={<Bell size={20} />} title="Notifications">What needs you now. Each line goes away when the work is done.</DialogHeader>
      {items.length === 0 ? <Empty icon={<Bell size={20} />} title="Nothing waits for you">No interview, task or offer needs you today.</Empty> : (
        <ul className="mt-3 max-h-[440px] divide-y divide-gray-100 overflow-y-auto">
          {items.map((x, i) => { const Icon = kinds[x.kind]; return (
            <li key={i}><Link href={target(x)} onClick={onClose} className="flex items-center gap-3 rounded-lg px-1 py-3 hover:bg-primary/[0.03]">
              <span className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-lg", x.kind === "Invoice" || x.kind === "Result" ? "bg-amber-50 text-amber-700" : "bg-primary/[0.07] text-primary")}><Icon size={17} aria-hidden="true" /></span>
              <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold leading-5 text-secondary">{x.title}</span><span className="block truncate text-[13px] text-gray-500">{x.atUtc && `${time(x.atUtc)} · `}{x.text}</span></span>
            </Link></li>
          ); })}
        </ul>
      )}
    </Dialog>
  );
}
