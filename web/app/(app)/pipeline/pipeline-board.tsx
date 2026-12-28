"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { CalendarClock, GripVertical, Users } from "lucide-react";
import { PlanInterview } from "@/components/interview";
import { MoveButtons, moveTo, nextStage } from "@/components/move";
import { toast } from "@/components/toast";
import { Empty } from "@/components/ui";
import { WhoSelect } from "@/components/who-select";
import { cx } from "@/lib/cx";
import { count, dayOf, plural, shortMoney, shortWeekday, time, today } from "@/lib/format";
import type { Option, PipelineCard, Stage } from "@/lib/types";

const columns: { stage: Stage; text: string; dot: string }[] = [
  { stage: "Submitted", text: "Sent to the client", dot: "bg-gray-400" }, { stage: "Interview", text: "Talking to the client", dot: "bg-primary" }, { stage: "Offer", text: "Waiting for a yes", dot: "bg-amber-500" },
];

export function PipelineBoard({ cards, who, people }: { cards: PipelineCard[]; who: string; people: Option[] }) {
  const [tab, setTab] = useState<Stage>("Submitted");
  const [held, setHeld] = useState<PipelineCard | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [pending, start] = useTransition();
  const now = today();
  const drop = (to: Stage) => {
    const x = held;
    setHeld(null);
    setOver(null);
    if (!x || x.stage === to) return;
    if (nextStage[x.stage] !== to) { toast("A candidate moves one step at a time, and only forward.", "danger"); return; }
    start(() => moveTo(x, to));
  };
  return (
    <>
      <div className="mt-5 flex items-center justify-between gap-3 max-lg:mt-0"><WhoSelect who={who} people={people} /><p className="text-[13px] text-gray-500 max-lg:hidden">Worth {shortMoney(cards.reduce((sum, x) => sum + x.expectedFee, 0))} if everybody is placed</p></div>
      <div role="tablist" aria-label="Stage" className="adm-seg mt-3 w-full lg:!hidden" data-full="">{columns.map((c) => <button key={c.stage} type="button" role="tab" aria-selected={tab === c.stage} onClick={() => setTab(c.stage)} className="adm-seg-item !px-2">{c.stage} {cards.filter((x) => x.stage === c.stage).length}</button>)}</div>
      <div className={cx("results mt-4 grid gap-4 max-lg:mt-3 lg:grid-cols-3", pending && "opacity-60")}>
        {columns.map((c) => {
          const list = cards.filter((x) => x.stage === c.stage);
          return (
            <section key={c.stage} aria-label={c.stage} onDragOver={(e) => { if (held) { e.preventDefault(); setOver(c.stage); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }} onDrop={(e) => { e.preventDefault(); drop(c.stage); }}
              className={cx("min-w-0 rounded-2xl border bg-white/50 p-2.5 transition-colors lg:max-h-[calc(100dvh-210px)] lg:min-h-[320px] lg:overflow-y-auto", tab !== c.stage && "max-lg:hidden", over === c.stage && held && held.stage !== c.stage ? "border-primary bg-primary/[0.05]" : "border-gray-200")}>
              <div className="flex items-center gap-2 px-2 pb-2.5 pt-1.5 max-lg:hidden"><span className={cx("h-2 w-2 rounded-full", c.dot)} aria-hidden="true" /><h2 className="text-[14px] font-semibold text-secondary">{c.stage}</h2><span className="text-[13px] text-gray-500">{c.text}</span><span className="ml-auto rounded-full bg-primary/[0.08] px-2 text-[13px] font-semibold tabular-nums text-primary">{count(list.length)}</span></div>
              {list.length === 0 ? <Empty icon={<Users size={20} />} title={`Nobody in ${c.stage.toLowerCase()}`} /> : (
                <ul className="space-y-2.5">
                  {list.map((x) => {
                    const days = Math.round((Date.parse(now) - Date.parse(x.changedOn)) / 86_400_000);
                    return (
                      <li key={x.id} draggable={x.canMove && !pending} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", x.name); setHeld(x); }} onDragEnd={() => { setHeld(null); setOver(null); }}
                        className={cx("rounded-xl border border-gray-200 bg-white p-3 shadow-sm", x.canMove && "lg:cursor-grab lg:active:cursor-grabbing", held?.id === x.id && "opacity-50")}>
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1"><Link href={`/candidates/${x.candidateId}`} draggable={false} className="block truncate text-[14px] font-semibold text-secondary hover:text-primary">{x.name}</Link><Link href={`/vacancies/${x.vacancyId}`} draggable={false} className="block truncate text-[13px] text-gray-500 hover:text-primary">{x.title}, {x.client}</Link></div>
                          {x.canMove && <GripVertical size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-gray-300 max-lg:hidden" />}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-gray-500"><span className={cx(days > 14 && "font-semibold text-amber-700")}>{days === 0 ? "today" : `${plural(days, "day")} here`}</span><span>{shortMoney(x.expectedFee)} fee</span><span className="truncate">{x.consultant}</span></div>
                        {x.interviewAtUtc && <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-primary"><CalendarClock size={14} aria-hidden="true" />{shortWeekday(dayOf(x.interviewAtUtc))}, {time(x.interviewAtUtc)}</p>}
                        {x.canMove && <div className="mt-2.5 flex items-center gap-1.5 border-t border-gray-100 pt-2.5">{x.stage !== "Offer" && <PlanInterview submission={x.id} name={x.name} compact />}<div className="min-w-0 flex-1"><MoveButtons x={x} compact /></div></div>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
