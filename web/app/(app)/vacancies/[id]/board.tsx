"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Search, UserPlus, Users } from "lucide-react";
import { Dialog, DialogActions, DialogHeader } from "@/components/dialog";
import { ActionButton } from "@/components/form";
import { PlanInterview } from "@/components/interview";
import { MoveButtons } from "@/components/move";
import { Avatar, Button, Empty, headButton, Notice, Spinner, StageBadge } from "@/components/ui";
import { findCandidates, putForward } from "@/lib/actions";
import { cx } from "@/lib/cx";
import { count, date, dayOf, money, plural, shortWeekday, time } from "@/lib/format";
import type { Candidate, Match, Stage, Vacancy } from "@/lib/types";

const order: Stage[] = ["Offer", "Interview", "Submitted", "Placed", "Rejected"];
const tabs = ["All", "Submitted", "Interview", "Offer", "Placed", "Rejected"] as const;

/** Everybody on this vacancy, the furthest first. */
export function Board({ vacancy: v }: { vacancy: Vacancy }) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("All");
  const cards = v.cards.filter((x) => tab === "All" || x.stage === tab).sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage));
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex min-h-[56px] items-center gap-2.5 border-b border-gray-100 px-4 py-2.5 sm:px-5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/[0.07] text-primary" aria-hidden="true"><Users size={16} /></span>
        <h2 className="flex-1 text-[14px] font-semibold text-secondary max-lg:text-[15.5px]">Candidates</h2>
        <span className="text-[13px] text-gray-500">{count(v.cards.length)} in total</span>
      </div>
      <div role="tablist" aria-label="Stage" className="flex gap-1.5 overflow-x-auto px-4 py-3 [scrollbar-width:none] sm:px-5">
        {tabs.map((x) => {
          const n = x === "All" ? v.cards.length : v.cards.filter((c) => c.stage === x).length;
          return (
            <button key={x} type="button" role="tab" aria-selected={tab === x} onClick={() => setTab(x)}
              className={cx("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold max-lg:h-11", tab === x ? "border-primary bg-primary text-white" : "border-gray-200 bg-white text-gray-600 hover:border-primary/40 hover:text-primary")}>
              {x}<span className={cx("tabular-nums", tab === x ? "text-white/80" : "text-gray-500")}>{n}</span>
            </button>
          );
        })}
      </div>
      {cards.length === 0 ? <Empty icon={<Users size={20} />} title={tab === "All" ? "Nobody yet" : `Nobody in ${tab.toLowerCase()}`}>{tab === "All" && v.canSubmit ? "Put the first candidate forward to start." : undefined}</Empty> : (
        <ul className="divide-y divide-gray-100 border-t border-gray-100">
          {cards.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 py-3 sm:px-5">
              <Avatar name={x.name} />
              <div className="min-w-[150px] flex-1">
                <Link href={`/candidates/${x.candidateId}`} className="block truncate text-[14px] font-semibold text-secondary hover:text-primary max-lg:text-[15px]">{x.name}</Link>
                <p className="truncate text-[13px] text-gray-500">{x.jobTitle} · {x.location} · since {date(x.changedOn)}</p>
                {x.interviewAtUtc && <p className="text-[13px] font-medium text-primary">Interview {shortWeekday(dayOf(x.interviewAtUtc))}, {time(x.interviewAtUtc)}</p>}
                {x.fee !== null && x.agreedPay !== null && <p className="text-[13px] font-medium text-emerald-700">Fee {money(x.fee)}, agreed pay {money(x.agreedPay)}{x.startsOn && `, starts ${date(x.startsOn)}`}</p>}
              </div>
              <StageBadge value={x.stage} />
              {v.canMove && x.stage !== "Placed" && x.stage !== "Rejected" && (
                <div className="flex items-center gap-1.5 max-lg:w-full">
                  {x.stage !== "Offer" && <PlanInterview submission={x.id} name={x.name} compact />}
                  <MoveButtons x={{ ...x, type: v.type, payFrom: v.payFrom, payTo: v.payTo, expectedFee: v.expectedFee }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The best people for this job, found by skills, job title and place. */
export function Matches({ vacancyId, people, canAdd }: { vacancyId: number; people: Match[]; canAdd: boolean }) {
  return (
    <ul className="divide-y divide-gray-100">
      {people.map((x) => (
        <li key={x.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/[0.08] text-[12px] font-bold tabular-nums text-primary" title="How well this person fits" aria-label={`Fits ${x.score} percent`}>{x.score}%</span>
          <div className="min-w-0 flex-1">
            <Link href={`/candidates/${x.id}`} className="block truncate text-[14px] font-semibold text-secondary hover:text-primary">{x.name}</Link>
            <p className="truncate text-[13px] text-gray-500">{x.jobTitle} · {x.location}{x.live > 0 && ` · in ${plural(x.live, "process", "processes")}`}</p>
            <p className="truncate text-[13px] text-primary" title={x.matching.join(", ")}>{x.matching.join(", ")}</p>
          </div>
          {canAdd && <ActionButton label="Add" name={`Put ${x.name} forward`} look="small" success={`${x.name} is put forward.`} action={() => putForward(vacancyId, x.id)} />}
        </li>
      ))}
    </ul>
  );
}

/** Search for people who are not on this vacancy yet. Without a search it suggests people from the same area. */
export function PutForward({ vacancyId, area, phone }: { vacancyId: number; area: string; phone: boolean }) {
  const [open, setOpen] = useState(false);
  const label = "Put a candidate forward";
  return (
    <>
      {phone
        ? <button type="button" aria-label={label} title={label} data-variant="primary" onClick={() => setOpen(true)} className="adm-icon-btn"><UserPlus size={18} strokeWidth={2} aria-hidden="true" /></button>
        : <button type="button" onClick={() => setOpen(true)} className={headButton(true)}><UserPlus size={16} aria-hidden="true" />{label}</button>}
      <Dialog open={open} onClose={() => setOpen(false)} label={label} width={560}><Finder vacancyId={vacancyId} area={area} onClose={() => setOpen(false)} /></Dialog>
    </>
  );
}

function Finder({ vacancyId, area, onClose }: { vacancyId: number; area: string; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<Candidate[] | null>(null);
  const [error, setError] = useState("");
  const [added, setAdded] = useState<number[]>([]);
  const [adding, setAdding] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const found = await findCandidates(vacancyId, q.trim() ? "" : area, q.trim());
        if (current) { setPeople(found); setError(""); }
      } catch {
        if (current) { setPeople([]); setError("The search did not work. Please try again."); }
      }
    }, q ? 300 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [q, area, vacancyId]);
  const change = (value: string) => { setQ(value); setPeople(null); };

  async function add(x: Candidate) {
    setAdding(x.id);
    setError("");
    try {
      const result = await putForward(vacancyId, x.id);
      if (result) setError(result.error); else setAdded((a) => [...a, x.id]);
    } catch { setError("The change could not be saved. Please try again."); }
    setAdding(null);
  }

  return (
    <>
      <DialogHeader icon={<UserPlus size={20} />} title="Put a candidate forward">{q.trim() ? "People who are not on this vacancy yet." : `Newest people from ${area}, not on this vacancy yet.`}</DialogHeader>
      <label className="relative mt-4 block"><span className="sr-only">Search candidates</span>
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
        <input data-first="" type="search" maxLength={80} value={q} onChange={(e) => change(e.target.value)} placeholder="Name, job title or email" className="form-input adm-input !pl-10" />
      </label>
      {error && <Notice className="mt-3">{error}</Notice>}
      <div className="mt-3 h-[340px] overflow-y-auto" aria-live="polite" aria-busy={!people}>
        {!people ? <p className="flex items-center justify-center gap-2 py-16 text-[14px] text-gray-500"><Spinner />Searching</p> : people.length === 0 ? !error && <Empty title="Nobody found">Try another name or job title.</Empty> : (
          <ul className="divide-y divide-gray-100">
            {people.map((x) => (
              <li key={x.id} className="flex items-center gap-3 py-2.5 pr-1">
                <Avatar name={x.name} />
                <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-semibold text-secondary">{x.name}</p><p className="truncate text-[13px] text-gray-500">{x.jobTitle} · {x.location}{x.live > 0 && ` · in ${plural(x.live, "other process", "other processes")}`}</p></div>
                {added.includes(x.id)
                  ? <span className="inline-flex items-center gap-1 px-2 text-[13px] font-semibold text-emerald-700"><Check size={15} aria-hidden="true" />Added</span>
                  : <button type="button" disabled={adding !== null} aria-label={`Put ${x.name} forward`} onClick={() => add(x)} className="inline-flex h-9 min-w-[68px] items-center justify-center rounded-lg border border-gray-200 bg-white px-3 text-[13px] font-semibold text-primary hover:border-primary/40 disabled:opacity-50 max-lg:h-11">{adding === x.id ? <Spinner /> : "Add"}</button>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <DialogActions><Button variant={added.length ? "primary" : "secondary"} onClick={onClose}>{added.length ? "Done" : "Close"}</Button></DialogActions>
    </>
  );
}
