import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Refresh } from "@/components/refresh";
import { headButton, Screen } from "@/components/ui";
import { WhoSelect } from "@/components/who-select";
import { get, getMe, getOptions, query, readSearch, whole } from "@/lib/api";
import { addDays, dayOf, monthName, plural } from "@/lib/format";
import type { Interview } from "@/lib/types";
import { Month } from "./month";

export const metadata: Metadata = { title: "Calendar" };

const shift = (month: string, by: number) => { const d = new Date(`${month}-01`); d.setUTCMonth(d.getUTCMonth() + by); return d.toISOString().slice(0, 7); };

export default async function Page({ searchParams }: PageProps<"/calendar">) {
  const [search, me, options] = await Promise.all([readSearch(searchParams, "month", "who"), getMe(), getOptions()]);
  const now = new Date().toISOString();
  const today = dayOf(now);
  const month = search.month && /^20\d{2}-(0[1-9]|1[0-2])$/.test(search.month) ? search.month : today.slice(0, 7);
  const who = search.who === "all" ? undefined : (options.consultants.find((x) => x.id === whole(search.who))?.id ?? (me.role === "Consultant" ? me.id : undefined));
  // Whole weeks, from Monday.
  const first = `${month}-01`;
  const start = addDays(first, -((new Date(first).getUTCDay() + 6) % 7));
  const last = addDays(`${shift(month, 1)}-01`, -1);
  const weeks = Math.ceil(((Date.parse(last) - Date.parse(start)) / 86_400_000 + 1) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  const interviews = await get<Interview[]>(`/interviews${query({ from: start, to: days.at(-1), consultant: who })}`);
  const shown = interviews.filter((x) => x.status !== "Cancelled");
  const inMonth = shown.filter((x) => dayOf(x.startsAtUtc).startsWith(month));
  const link = (m: string) => `/calendar${query({ month: m, who: who ?? "all" })}`;
  const step = "grid h-11 w-11 place-items-center rounded-lg border border-gray-200 bg-white text-gray-600 hover:border-primary/40 hover:text-primary";
  return (
    <Screen title="Calendar" text="Interviews with clients, in UK time." actions={<Refresh />} phoneActions={<Refresh phone />}>
      <div className="mt-5 flex flex-wrap items-center gap-2 max-lg:mt-0">
        <Link href={link(shift(month, -1))} scroll={false} aria-label="Month before" className={step}><ChevronLeft size={18} aria-hidden="true" /></Link>
        <h2 className="min-w-[160px] text-center text-[16px] font-semibold text-secondary max-lg:flex-1">{monthName(first)}</h2>
        <Link href={link(shift(month, 1))} scroll={false} aria-label="Month after" className={step}><ChevronRight size={18} aria-hidden="true" /></Link>
        {month !== today.slice(0, 7) && <Link href={link(today.slice(0, 7))} scroll={false} className={headButton()}>This month</Link>}
        <p className="ml-auto text-[13px] text-gray-500 max-lg:hidden">{plural(inMonth.length, "interview")} this month</p>
        <WhoSelect who={who ? String(who) : "all"} people={options.consultants} />
      </div>
      <Month days={days} month={month} today={today} now={now} interviews={shown} />
    </Screen>
  );
}
