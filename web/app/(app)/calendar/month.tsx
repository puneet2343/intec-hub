"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Dialog, DialogActions } from "@/components/dialog";
import { InterviewItem } from "@/components/interview";
import { Button, Empty } from "@/components/ui";
import { cx } from "@/lib/cx";
import { dayOf, plural, time, weekday } from "@/lib/format";
import type { Interview } from "@/lib/types";

/** A month in weeks on computers, a list of days on phones. */
export function Month({ days, month, today, now, interviews }: { days: string[]; month: string; today: string; now: string; interviews: Interview[] }) {
  const [day, setDay] = useState(today);
  const [open, setOpen] = useState(false);
  const byDay = Map.groupBy(interviews, (x) => dayOf(x.startsAtUtc));
  const list = byDay.get(day) ?? [];
  const agenda = days.filter((d) => d.startsWith(month) && byDay.has(d));
  const tone = (x: Interview) => (x.status === "Done" ? "bg-emerald-50 text-emerald-800" : x.startsAtUtc <= now ? "bg-amber-50 text-amber-800" : "bg-primary/[0.08] text-primary");
  return (
    <>
      <section aria-label="Month" className="results mt-4 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm max-lg:hidden">
        <div className="grid grid-cols-7 border-b border-gray-200">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => <p key={x} className="px-3 py-2.5 text-[12px] font-semibold uppercase tracking-[0.045em] text-gray-500">{x}</p>)}</div>
        <div className="grid grid-cols-7">
          {days.map((d, i) => {
            const items = byDay.get(d) ?? [];
            return (
              <button key={d} type="button" aria-label={`${weekday(d)}, ${plural(items.length, "interview")}`} onClick={() => { setDay(d); setOpen(true); }}
                className={cx("flex h-[122px] min-w-0 flex-col items-stretch gap-1 border-gray-100 p-2 text-left align-top transition-colors hover:bg-primary/[0.03]", i % 7 < 6 && "border-r", i < days.length - 7 && "border-b", !d.startsWith(month) && "bg-gray-50/60 opacity-60")}>
                <span className={cx("grid h-6 w-6 place-items-center rounded-full text-[13px] font-semibold tabular-nums", d === today ? "bg-primary text-white" : "text-gray-600")}>{Number(d.slice(8))}</span>
                {items.slice(0, 3).map((x) => <span key={x.id} className={cx("truncate rounded-md px-1.5 py-0.5 text-[12px] font-semibold leading-[16px]", tone(x))}>{time(x.startsAtUtc)} {x.candidate}</span>)}
                {items.length > 3 && <span className="px-1.5 text-[12px] font-medium text-gray-500">{items.length - 3} more</span>}
              </button>
            );
          })}
        </div>
      </section>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-gray-500 max-lg:hidden">{[["bg-primary", "Planned"], ["bg-amber-500", "Result missing"], ["bg-emerald-500", "Done"]].map(([c, l]) => <span key={l} className="inline-flex items-center gap-1.5"><span className={cx("h-2 w-2 rounded-full", c)} />{l}</span>)}</p>
      <div className="results mt-3 space-y-3 lg:hidden">
        {agenda.length === 0 ? <div className="adm-card"><Empty icon={<CalendarDays size={20} />} title="No interviews this month">Plan one from a vacancy or from the pipeline.</Empty></div> : agenda.map((d) => (
          <section key={d} aria-label={weekday(d)} className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <h2 className={cx("border-b border-gray-100 px-4 py-2.5 text-[14px] font-semibold", d === today ? "text-primary" : "text-secondary")}>{weekday(d)}{d === today && ", today"}</h2>
            <ul className="divide-y divide-gray-100">{byDay.get(d)!.map((x) => <li key={x.id} className="px-4 py-3"><InterviewItem x={x} now={now} day={false} /></li>)}</ul>
          </section>
        ))}
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} label={weekday(day)} width={600}>
        <h2 className="adm-dialog-title">{weekday(day)}</h2>
        {list.length === 0 ? <Empty icon={<CalendarDays size={20} />} title="No interviews on this day">Plan one from a vacancy or from the pipeline.</Empty> : <ul className="mt-3 divide-y divide-gray-100">{list.map((x) => <li key={x.id} className="py-3.5"><InterviewItem x={x} now={now} day={false} /></li>)}</ul>}
        <DialogActions><Button onClick={() => setOpen(false)}>Close</Button></DialogActions>
      </Dialog>
    </>
  );
}
