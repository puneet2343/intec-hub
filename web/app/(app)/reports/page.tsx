import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChartColumnBig, ChartPie, Clock3, Download, Inbox, PoundSterling, Send, Trophy, UserRoundCheck, Users } from "lucide-react";
import { AreaBars } from "@/components/bars";
import { MonthBars, TypeDonut } from "@/components/charts";
import { Refresh } from "@/components/refresh";
import { BarLink, Empty, headButton, Meter, Metric, Panel, Screen } from "@/components/ui";
import { ApiError, get, getOptions, query, readSearch, whole } from "@/lib/api";
import { cx } from "@/lib/cx";
import { day } from "@/lib/filters";
import { count, date, money, monthName, shortMoney } from "@/lib/format";
import type { Period, Report } from "@/lib/types";
import { PrintButton, ReportFilters } from "./report-filters";

export const metadata: Metadata = { title: "Reports & Export" };

/** Buttons for the periods people ask for most. All end on the last day that has numbers. */
function quick({ from, to }: Period) {
  const end = new Date(to);
  const back = (months: number) => new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - months, 1)).toISOString().slice(0, 10);
  const year = end.getUTCFullYear();
  return [["This month", back(0), to], ["Last 3 months", back(2), to], ["Last 12 months", back(11), to], ["This year", `${year}-01-01`, to], ["Last year", `${year - 1}-01-01`, `${year - 1}-12-31`], ["All time", from, to]]
    .filter(([, a, b]) => b >= from && a <= to).map(([label, a, b]) => ({ label, from: a < from ? from : a, to: b }))
    .filter((x, i, all) => all.findIndex((y) => y.from === x.from && y.to === x.to) === i); // in December, "this year" is also "last 12 months"
}

export default async function Page({ searchParams }: PageProps<"/reports">) {
  const [search, options] = await Promise.all([readSearch(searchParams, "from", "to", "who"), getOptions()]);
  const filter = { from: day(search.from), to: day(search.to), consultant: whole(search.who) };
  let r: Report | null = null;
  let error = "";
  try {
    r = await get<Report>(`/reports${query(filter)}`);
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    error = e.message;
  }
  const from = r?.period.from ?? filter.from ?? "";
  const to = r?.period.to ?? filter.to ?? "";
  const who = filter.consultant ? String(filter.consultant) : "";
  const file = `/reports/excel${query({ from, to, consultant: who })}`;
  const person = options.consultants.find((x) => String(x.id) === who)?.name ?? "Whole company";

  return (
    <Screen title="Reports & Export" text="Fees and placements for any period, ready for Excel or paper."
      actions={<><Refresh />{r && <><PrintButton /><a href={file} download className={headButton(true)}><Download size={15} aria-hidden="true" />Export Excel</a></>}</>}
      phoneActions={r && <BarLink href={file} download label="Export Excel" primary icon={<Download size={18} />} />}>
      <div className="report-page">
        {r && (
          <nav aria-label="Quick periods" className="mt-4 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] max-lg:mt-0 print:hidden">
            {quick(r.available).map((x) => {
              const on = x.from === from && x.to === to;
              return <Link key={x.label} href={`/reports${query({ from: x.from, to: x.to, who })}`} scroll={false} aria-current={on ? "true" : undefined} className={cx("inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium transition-colors max-lg:h-11", on ? "border-primary bg-primary text-white hover:text-white" : "border-gray-200 bg-white text-gray-600 hover:border-primary/30 hover:text-primary")}>{x.label}</Link>;
            })}
          </nav>
        )}
        <ReportFilters key={`${from}|${to}|${who}`} from={from} to={to} who={who} people={options.consultants} />
        {!r ? <Panel className="mt-4"><Empty icon={<Inbox size={20} />} title="No report for this choice" action={<Link href="/reports" className={headButton()}>Start again</Link>}>{error}</Empty></Panel> : (
          <div className="results mt-4 space-y-3 lg:space-y-5">
            <p className="text-[14px] text-gray-500"><b className="font-semibold text-secondary">{person}</b>, {date(from)} to {date(to)}</p>
            <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-6 print:grid-cols-3">
              <Metric title="Fees" value={money(r.totals.fees)} text={r.totals.placements ? `${shortMoney(r.totals.fees / r.totals.placements)} each` : "No placements"} icon={<PoundSterling size={17} />} accent />
              <Metric title="Placements" value={count(r.totals.placements)} text="People who got the job" icon={<Trophy size={17} />} />
              <Metric title="Put forward" value={count(r.totals.submissions)} text="Sent to clients" icon={<Send size={17} />} />
              <Metric title="Interviews" value={count(r.totals.interviews)} text="Started in this period" icon={<UserRoundCheck size={17} />} />
              <Metric title="Interviews each" value={r.totals.interviewsPerPlacement?.toFixed(1) ?? "None"} text="For one placement" icon={<Users size={17} />} />
              <Metric title="Days to fill" value={r.totals.daysToFill?.toFixed(0) ?? "None"} text="From opened to placed" icon={<Clock3 size={17} />} />
            </div>
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)] lg:gap-5">
              <Panel title="Fees by month" icon={<ChartColumnBig size={16} />}><MonthBars rows={r.months.toReversed().map((x) => ({ label: monthName(x.month).replace(/^(\w{3})\w* (\d\d)(\d\d)$/, "$1 $3"), fullLabel: monthName(x.month), fees: x.fees, placements: x.placements }))} /></Panel>
              <Panel title="Fees by type" icon={<ChartPie size={16} />}><TypeDonut rows={r.types} /></Panel>
            </div>
            <Panel title="By consultant" text="Fees against the target for this period" icon={<Users size={16} />} bodyClassName="overflow-x-auto">
              <table className="data-table min-w-[620px]">
                <thead><tr><th>Consultant</th><th className="!text-right">Placements</th><th className="!text-right">Fees</th><th className="!text-right">Target</th><th className="w-[24%]">Reached</th></tr></thead>
                <tbody>{r.consultants.map((x) => {
                  const reached = x.target > 0 ? Math.round((x.fees / x.target) * 100) : null;
                  return <tr key={x.id}><td className="font-semibold">{x.name}</td><td className="!text-right tabular-nums">{count(x.placements)}</td><td className="!text-right font-semibold tabular-nums">{money(x.fees)}</td><td className="!text-right tabular-nums">{money(x.target)}</td><td>{reached === null ? "No target" : <><span className="font-semibold">{reached}%</span><Meter percent={reached} className="mt-1.5" /></>}</td></tr>;
                })}</tbody>
              </table>
            </Panel>
            <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)] lg:gap-5">
              <Panel title="By month" icon={<CalendarDays size={16} />} bodyClassName="overflow-x-auto">
                {r.months.length === 0 ? <Empty title="No placements in this period" /> : (
                  <table className="data-table">
                    <thead><tr><th>Month</th><th className="!text-right">Placements</th><th className="!text-right">Fees</th><th className="!text-right">Change</th></tr></thead>
                    <tbody>{r.months.map((x) => {
                      const p = x.changePercent === null ? null : Math.round(x.changePercent);
                      return <tr key={x.month}><td className="font-semibold">{monthName(x.month)}</td><td className="!text-right tabular-nums">{x.placements}</td><td className="!text-right tabular-nums">{money(x.fees)}</td><td className={cx("!text-right font-semibold tabular-nums", !!p && (p > 0 ? "!text-emerald-700" : "!text-red-700"))}>{p === null ? <span className="font-normal text-gray-500">First month</span> : `${p > 0 ? "+" : ""}${p}%`}</td></tr>;
                    })}</tbody>
                  </table>
                )}
              </Panel>
              <Panel title="Fees by area" icon={<ChartColumnBig size={16} />}><AreaBars rows={r.areas} /></Panel>
            </div>
          </div>
        )}
      </div>
    </Screen>
  );
}
