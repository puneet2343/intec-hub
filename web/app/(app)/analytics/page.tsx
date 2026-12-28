import type { Metadata } from "next";
import { ArrowDown, ChartSpline, Clock3, Inbox, PoundSterling, Target, TrendingUp, Trophy, Users } from "lucide-react";
import { AreaBars, TargetBars } from "@/components/bars";
import { Change } from "@/components/change";
import { FeeTrend, TypeDonut } from "@/components/charts";
import { RangeBar } from "@/components/range-bar";
import { Refresh } from "@/components/refresh";
import { Empty, Metric, Panel, Screen, StageDot } from "@/components/ui";
import { loadDashboard } from "@/lib/dashboard";
import { count, date, plural, shortMoney } from "@/lib/format";

export const metadata: Metadata = { title: "Analytics" };

export default async function Page({ searchParams }: PageProps<"/analytics">) {
  const { range, who, people, data: d } = await loadDashboard(searchParams);
  const steps = d ? [{ name: "Put forward", value: d.now.submissions }, { name: "Interviews", value: d.now.interviews }, { name: "Placements", value: d.now.placements }] : [];
  const live = d ? d.stages.reduce((sum, x) => sum + x.count, 0) : 0;
  return (
    <Screen title="Analytics" text={d ? `${date(d.period.from)} to ${date(d.period.to)}, compared with the same length of time before it.` : undefined} actions={<Refresh />} phoneActions={<Refresh phone />}>
      <RangeBar range={range} who={who} people={people} />
      {!d ? <Panel className="mt-5"><Empty icon={<Inbox size={20} />} title="No numbers yet">There are no vacancies to count yet.</Empty></Panel> : (
        <div className="results mt-4 space-y-3 max-lg:mt-0 lg:space-y-5">
          <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-5">
            <Metric title="Fees" value={shortMoney(d.now.fees)} text={<Change now={d.now.fees} before={d.before?.fees} />} icon={<PoundSterling size={17} />} accent />
            <Metric title="Placements" value={count(d.now.placements)} text={<Change now={d.now.placements} before={d.before?.placements} />} icon={<Trophy size={17} />} />
            <Metric title="Forecast" value={shortMoney(d.forecast)} text={plural(d.openVacancies, "open vacancy", "open vacancies")} icon={<TrendingUp size={17} />} />
            <Metric title="Interviews each" value={d.now.interviewsPerPlacement?.toFixed(1) ?? "None"} text={<Change now={d.now.interviewsPerPlacement} before={d.before?.interviewsPerPlacement} lessIsBetter />} icon={<Users size={17} />} />
            <div className="max-lg:col-span-2"><Metric title="Days to fill" value={d.now.daysToFill?.toFixed(0) ?? "None"} text={<Change now={d.now.daysToFill} before={d.before?.daysToFill} lessIsBetter />} icon={<Clock3 size={17} />} /></div>
          </div>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)] lg:gap-5">
            <Panel title={`Fees by ${d.trendUnit}`} text="Agreed fees on the day of the placement" icon={<ChartSpline size={16} />}><FeeTrend points={d.trend} label={`Fees by ${d.trendUnit}`} /></Panel>
            <Panel title="From put forward to placed" text="What happened in this period">
              <ol>
                {steps.map((x, i) => (
                  <li key={x.name}>
                    {i > 0 && <p className="flex items-center gap-1.5 py-2 pl-1 text-[13px] text-gray-500"><ArrowDown size={13} aria-hidden="true" />{steps[i - 1].value > 0 ? `${Math.round((x.value / steps[i - 1].value) * 100)}% continued` : "Nobody yet"}</p>}
                    <div className="flex items-baseline justify-between text-[14px]"><span className="font-medium text-secondary">{x.name}</span><b className="font-semibold tabular-nums text-secondary">{count(x.value)}</b></div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-primary" style={{ width: `${steps[0].value ? Math.min(100, (x.value / steps[0].value) * 100) : 0}%` }} /></div>
                  </li>
                ))}
              </ol>
              <div className="mt-5 border-t border-gray-100 pt-4">
                <p className="text-[13px] font-medium text-gray-500">In process now: <b className="text-secondary">{count(live)}</b></p>
                <ul className="mt-2 flex flex-wrap gap-2">{d.stages.map((x) => <li key={x.stage} className="flex items-center gap-1.5 text-[14px] font-semibold tabular-nums text-secondary"><StageDot value={x.stage} />{count(x.count)}</li>)}</ul>
              </div>
            </Panel>
          </div>
          <div className="grid gap-3 lg:grid-cols-3 lg:gap-5">
            <Panel title="Consultants" text="The dark line is the target" icon={<Target size={16} />}><TargetBars rows={d.consultants} /></Panel>
            <Panel title="Fees by area"><AreaBars rows={d.areas} /></Panel>
            <Panel title="Fees by type"><TypeDonut rows={d.types} /></Panel>
          </div>
        </div>
      )}
    </Screen>
  );
}
