import type { Metadata } from "next";
import Link from "next/link";
import { BriefcaseBusiness, ChartColumnBig, ChevronRight, Inbox, Kanban, Plus, Upload } from "lucide-react";
import { Change } from "@/components/change";
import { RangeBar } from "@/components/range-bar";
import { FrameButtons } from "@/components/frame-buttons";
import { Refresh } from "@/components/refresh";
import { BarLink, Empty, Meter, Panel, Screen, StageDot } from "@/components/ui";
import { get, query, whole } from "@/lib/api";
import { loadDashboard } from "@/lib/dashboard";
import { addDays, count, date, dayOf, interviewKind, money, plural, shortMoney, shortWeekday, time, today } from "@/lib/format";
import { linkTo } from "@/lib/nav";
import type { Interview, Page as PageOf, Task } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Page({ searchParams }: PageProps<"/">) {
  const { me, range, who, people, data: d } = await loadDashboard(searchParams);
  const day = today();
  const [interviews, tasks] = await Promise.all([
    get<Interview[]>(`/interviews${query({ from: day, to: addDays(day, 13), consultant: whole(who) })}`),
    get<PageOf<Task>>(`/tasks${query({ assignee: me.id })}`),
  ]);
  const next = interviews.filter((x) => x.status === "Planned").slice(0, 5);
  const mayAdd = me.role !== "Resourcer";
  const actions = [
    mayAdd ? { href: "/vacancies/new", title: "New vacancy", icon: Plus } : { href: "/upload", title: "Import", icon: Upload },
    { href: "/vacancies", title: "Vacancies", icon: BriefcaseBusiness },
    { href: "/pipeline", title: "Pipeline", icon: Kanban },
    { href: "/reports", title: "Reports", icon: ChartColumnBig },
  ];
  const reached = d && d.target > 0 ? Math.round((d.now.fees / d.target) * 100) : null;
  const all = d ? d.types.reduce((sum, x) => sum + x.amount, 0) : 0;

  return (
    <Screen title="Dashboard" text={`Hello ${me.name.split(" ")[0]}. This is where the business stands now.`} actions={<Refresh every={60} />}
      phoneActions={<><FrameButtons />{mayAdd && <BarLink href="/vacancies/new" label="New vacancy" primary icon={<Plus size={20} strokeWidth={2.2} />} />}</>}>
      <RangeBar range={range} who={who} people={people} />
      {!d ? (
        <Panel className="mt-5"><Empty icon={<Inbox size={20} />} title="No numbers yet">Add a vacancy and put a candidate forward. The numbers appear here at once.</Empty></Panel>
      ) : (
        <div className="results mt-4 space-y-3 max-lg:mt-0 lg:space-y-5">
          <div className="grid gap-3 lg:grid-cols-5 lg:gap-5">
            <article className="min-w-0 rounded-[16px] border border-primary/15 bg-white p-3.5 shadow-[0_6px_24px_rgba(40,63,143,0.08)] sm:p-4 lg:col-span-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[13px] font-bold uppercase tracking-[0.04em] text-emerald-700"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />Live</span>
                <span className="truncate text-[13px] text-gray-500">{date(d.period.from)} to {date(d.period.to)}</span>
              </div>
              <h2 className="mt-2 text-[14px] font-medium leading-5 text-gray-500">Fees from placements</h2>
              <p className="flex flex-wrap items-baseline gap-x-3 font-heading text-[32px] font-bold leading-10 tracking-[-0.035em] text-secondary">{money(d.now.fees)}<span className="text-[13px] font-medium tracking-normal"><Change now={d.now.fees} before={d.before?.fees} /></span></p>
              {reached !== null && (
                <div className="mt-3">
                  <div className="flex items-baseline justify-between gap-2 text-[13px]"><span className="font-semibold text-secondary">{reached}% of target</span><span className="text-gray-500">Target {money(d.target)}</span></div>
                  <Meter percent={reached} className="mt-1.5" />
                </div>
              )}
              {all > 0 && (
                <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-gray-100 pt-3">
                  {d.types.map((x) => <div key={x.name} className="min-w-0"><dt className="truncate text-[13px] text-gray-500">{x.name}</dt><dd className="text-[14px] font-semibold tabular-nums text-secondary">{shortMoney(x.amount)} <span className="font-medium text-gray-500">{Math.round((x.amount / all) * 100)}%</span></dd></div>)}
                </dl>
              )}
              <Link href={`/reports${query({ from: d.period.from, to: d.period.to, who: whole(who) })}`} className="btn btn-primary mt-3.5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold"><ChartColumnBig size={18} aria-hidden="true" />Open the full report</Link>
            </article>
            <section aria-label="Key numbers" className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:col-span-2">
              <KeyNumber label="Placements" value={count(d.now.placements)}><Change now={d.now.placements} before={d.before?.placements} /></KeyNumber>
              <KeyNumber label="Forecast from open work" value={shortMoney(d.forecast)} highlight>{plural(d.openVacancies, "open vacancy", "open vacancies")}</KeyNumber>
              <KeyNumber label="Interviews per placement" value={d.now.interviewsPerPlacement?.toFixed(1) ?? "None yet"}><Change now={d.now.interviewsPerPlacement} before={d.before?.interviewsPerPlacement} lessIsBetter /></KeyNumber>
              <KeyNumber label="Days to fill" value={d.now.daysToFill?.toFixed(0) ?? "None yet"}><Change now={d.now.daysToFill} before={d.before?.daysToFill} lessIsBetter /></KeyNumber>
            </section>
          </div>

          <div className="grid gap-3 lg:grid-cols-5 lg:gap-5">
            <div className="min-w-0 space-y-3 lg:col-span-2 lg:space-y-5">
              <nav aria-label="Quick actions" className="grid grid-cols-2 gap-2 sm:gap-3">
                {actions.map((x) => (
                  <Link key={x.href} href={x.href} className="group flex min-h-[52px] min-w-0 items-center gap-2.5 rounded-[14px] border border-gray-200 bg-white px-3 py-2 shadow-[0_4px_16px_rgba(15,23,41,0.035)] transition-colors hover:border-primary/30 hover:bg-primary/[0.025] lg:min-h-[64px]">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-primary/10 bg-primary/[0.07] text-primary"><x.icon size={18} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-secondary">{x.title}</span>
                    <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-gray-300 transition-colors group-hover:text-primary max-sm:hidden" />
                  </Link>
                ))}
              </nav>
              <ListCard title="Needs attention" href="/vacancies?sort=Oldest">
                {d.attention.length === 0 && <p className="px-4 py-6 text-center text-[13px] text-gray-500">Nothing is standing still. Every open vacancy moved lately.</p>}
                {d.attention.slice(0, 4).map((x) => (
                  <Row key={`${x.vacancyId}${x.reason}`} href={`/vacancies/${x.vacancyId}`} title={x.title} text={`${x.client} · ${x.consultant}`}
                    end={<span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2 py-1 text-[12px] font-semibold text-amber-700"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />{x.reason}</span>} note={plural(x.days, "day")} />
                ))}
              </ListCard>
            </div>
            <div className="min-w-0 lg:col-span-3">
              <ListCard title="Recent activity" href="/vacancies?status=all">
                {d.recent.length === 0 && <p className="px-4 py-6 text-center text-[13px] text-gray-500">No changes yet. Every move of a candidate appears here.</p>}
                {d.recent.map((x, i) => <Row key={i} href={`/vacancies/${x.vacancyId}`} title={x.candidate} text={`${x.title} · ${x.client}`} end={<StageDot value={x.stage} />} note={date(x.on)} />)}
              </ListCard>
            </div>
          </div>
          <div className="grid gap-3 lg:grid-cols-2 lg:gap-5">
            <ListCard title="Next interviews" href="/calendar">
              {next.length === 0 && <p className="px-4 py-6 text-center text-[13px] text-gray-500">No interviews in the next two weeks.</p>}
              {next.map((x) => <Row key={x.id} href={`/vacancies/${x.vacancyId}`} title={x.candidate} text={`${x.title} · ${x.client}`} end={<span className="shrink-0 text-[13px] font-semibold text-primary">{dayOf(x.startsAtUtc) === day ? "Today" : shortWeekday(dayOf(x.startsAtUtc))}, {time(x.startsAtUtc)}</span>} note={interviewKind[x.kind]} />)}
            </ListCard>
            <ListCard title="Your tasks" href="/tasks">
              {tasks.items.length === 0 && <p className="px-4 py-6 text-center text-[13px] text-gray-500">Nothing to do. Well done.</p>}
              {tasks.items.slice(0, 5).map((x) => <Row key={x.id} href={x.on && x.onId ? linkTo(x.on, x.onId) : "/tasks"} title={x.title} text={x.onName ?? `From ${x.createdBy}`} end={x.dueOn < day ? <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[12px] font-semibold text-red-700">Overdue</span> : <span className="shrink-0 text-[13px] font-semibold text-gray-600">{x.dueOn === day ? "Today" : shortWeekday(x.dueOn)}</span>} note={date(x.dueOn)} />)}
            </ListCard>
          </div>
        </div>
      )}
    </Screen>
  );
}

const KeyNumber = ({ label, value, highlight, children }: { label: string; value: string; highlight?: boolean; children: React.ReactNode }) => (
  <article className="min-w-0 rounded-[14px] border border-gray-200 bg-white px-3 py-2.5 shadow-[0_4px_16px_rgba(15,23,41,0.035)] lg:flex lg:flex-col lg:justify-center lg:px-4">
    <p className={`font-heading text-[21px] font-bold leading-6 tracking-[-0.03em] lg:text-[24px] lg:leading-7 ${highlight ? "text-primary" : "text-secondary"}`}>{value}</p>
    <h2 className="mt-0.5 truncate text-[13px] font-normal leading-5 tracking-normal text-gray-500">{label}</h2>
    <p className="mt-0.5 truncate text-[12px] leading-4 text-gray-500">{children}</p>
  </article>
);

const ListCard = ({ title, href, children }: { title: string; href: string; children: React.ReactNode }) => (
  <section className="min-w-0 overflow-hidden rounded-[16px] border border-gray-200 bg-white shadow-[0_6px_24px_rgba(15,23,41,0.04)]">
    <div className="flex items-center justify-between gap-3 border-b border-gray-100 py-1 pl-3.5 pr-1.5 sm:pl-4">
      <h2 className="text-[14px] font-semibold text-secondary">{title}</h2>
      <Link href={href} aria-label={`${title}: view all`} className="group inline-flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[13px] font-semibold text-primary hover:text-primary-dark">View all<ChevronRight size={13} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" /></Link>
    </div>
    <div className="divide-y divide-gray-100">{children}</div>
  </section>
);

const Row = ({ href, title, text, end, note }: { href: string; title: string; text: string; end: React.ReactNode; note: string }) => (
  <Link href={href} className="block min-w-0 px-3.5 py-2 transition-colors hover:bg-primary/[0.03] sm:px-4">
    <span className="flex items-center justify-between gap-2"><span className="min-w-0 flex-1 truncate text-[14px] font-semibold leading-5 text-secondary">{title}</span>{end}</span>
    <span className="flex items-center justify-between gap-3 text-[13px] leading-[18px] text-gray-500"><span className="min-w-0 truncate" title={text}>{text}</span><span className="shrink-0">{note}</span></span>
  </Link>
);
