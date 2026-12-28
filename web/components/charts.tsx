"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money, plural, shortMoney } from "@/lib/format";
import type { AmountRow, ChartPoint } from "@/lib/types";

const primary = "#283F8F";
// Checked for colour blindness. Each job type always keeps its colour.
const typeColour: Record<string, string> = { Permanent: "#4361EE", Contract: "#1F8F6E", Executive: "#B7791F" };
const axis = { tick: { fontSize: 12, fill: "#5B6576" }, tickLine: false, axisLine: false } as const;
const margin = { top: 8, right: 8, left: 0, bottom: 0 };
const first = { width: 600, height: 260 };

const Tip = ({ title, value, note }: { title: string; value: string; note?: string }) => (
  <div className="rounded-[10px] border border-gray-200 bg-white px-3 py-2 text-[12px] shadow-[0_8px_25px_rgba(15,23,41,0.08)]">
    <p className="text-gray-500">{title}</p><p className="mt-0.5 text-[14px] font-semibold text-secondary">{value}</p>{note && <p className="text-gray-500">{note}</p>}
  </div>
);

export function FeeTrend({ points, label }: { points: ChartPoint[]; label: string }) {
  return (
    <figure role="img" aria-label={`${label}. Highest: ${money(Math.max(0, ...points.map((x) => x.value)))}.`} className="h-[260px] w-full max-lg:h-[210px]">
      <ResponsiveContainer width="100%" height="100%" initialDimension={first}>
        <AreaChart data={points} margin={margin} accessibilityLayer={false}>
          <defs><linearGradient id="fees" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={primary} stopOpacity={0.24} /><stop offset="100%" stopColor={primary} stopOpacity={0.02} /></linearGradient></defs>
          <CartesianGrid stroke="#e8ecef" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" {...axis} minTickGap={22} dy={6} />
          <YAxis {...axis} width={54} tickFormatter={shortMoney} tickCount={5} />
          <Tooltip cursor={{ stroke: primary, strokeOpacity: 0.25 }} content={({ active, payload }) => { const x = payload?.[0]?.payload as ChartPoint | undefined; return active && x ? <Tip title={x.fullLabel} value={money(x.value)} /> : null; }} />
          <Area type="monotone" dataKey="value" stroke={primary} strokeWidth={2} fill="url(#fees)" activeDot={{ r: 4.5, stroke: "#fff", strokeWidth: 2 }} />
        </AreaChart>
      </ResponsiveContainer>
    </figure>
  );
}

export type MonthBar = { label: string; fullLabel: string; fees: number; placements: number };
export function MonthBars({ rows }: { rows: MonthBar[] }) {
  return (
    <figure role="img" aria-label="Fees by month. The table below shows the same numbers." className="h-[260px] w-full max-lg:h-[210px]">
      <ResponsiveContainer width="100%" height="100%" initialDimension={first}>
        <BarChart data={rows} margin={margin} accessibilityLayer={false} barCategoryGap="28%">
          <CartesianGrid stroke="#e8ecef" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" {...axis} minTickGap={14} dy={6} />
          <YAxis {...axis} width={54} tickFormatter={shortMoney} tickCount={5} />
          <Tooltip cursor={{ fill: "rgba(40,63,143,0.05)" }} content={({ active, payload }) => { const x = payload?.[0]?.payload as MonthBar | undefined; return active && x ? <Tip title={x.fullLabel} value={money(x.fees)} note={plural(x.placements, "placement")} /> : null; }} />
          <Bar dataKey="fees" fill={primary} radius={[4, 4, 0, 0]} maxBarSize={34} />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function TypeDonut({ rows }: { rows: AmountRow[] }) {
  const total = rows.reduce((sum, x) => sum + x.amount, 0);
  if (total === 0) return <p className="py-10 text-center text-[14px] text-gray-500">No placements in this period.</p>;
  return (
    <div className="@container"><div className="flex flex-col items-center gap-5 @[350px]:flex-row">
      <div className="relative h-[170px] w-[170px] shrink-0" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 170, height: 170 }}>
          <PieChart accessibilityLayer={false}>
            <Pie data={rows} dataKey="amount" nameKey="name" innerRadius={56} outerRadius={80} paddingAngle={2} cornerRadius={3} stroke="none" startAngle={90} endAngle={-270}>
              {rows.map((x) => <Cell key={x.name} fill={typeColour[x.name] ?? "#8A93A3"} />)}
            </Pie>
            <Tooltip content={({ active, payload }) => { const x = payload?.[0]?.payload as AmountRow | undefined; return active && x ? <Tip title={x.name} value={money(x.amount)} note={plural(x.count, "placement")} /> : null; }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div><p className="text-[19px] font-bold tracking-[-0.03em] text-secondary">{shortMoney(total)}</p><p className="text-[12px] text-gray-500">fees</p></div></div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-3">
        {rows.map((x) => (
          <li key={x.name} className="flex items-center gap-2.5 text-[14px]">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: typeColour[x.name] ?? "#8A93A3" }} aria-hidden="true" />
            <span className="min-w-0 flex-1"><span className="font-semibold text-secondary">{x.name}</span><span className="block text-[13px] text-gray-500">{plural(x.count, "placement")}</span></span>
            <span className="text-right tabular-nums"><span className="font-semibold text-secondary">{shortMoney(x.amount)}</span><span className="block text-[13px] text-gray-500">{Math.round((x.amount / total) * 100)}%</span></span>
          </li>
        ))}
      </ul>
    </div></div>
  );
}
