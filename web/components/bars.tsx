import { money, plural, shortMoney } from "@/lib/format";
import type { AmountRow, ConsultantRow } from "@/lib/types";

/** Longest bar first. The number stands next to its name, so no axis is needed. */
export function AreaBars({ rows }: { rows: AmountRow[] }) {
  const top = Math.max(1, ...rows.map((x) => x.amount));
  if (rows.length === 0) return <p className="py-10 text-center text-[14px] text-gray-500">No placements in this period.</p>;
  return (
    <ul className="space-y-3.5">
      {rows.map((x) => (
        <li key={x.name}>
          <div className="flex items-baseline justify-between gap-3 text-[14px]"><span className="min-w-0 truncate font-medium text-secondary">{x.name}</span><span className="shrink-0 tabular-nums text-gray-500">{plural(x.count, "placement")} <b className="ml-1.5 font-semibold text-secondary">{shortMoney(x.amount)}</b></span></div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-primary" style={{ width: `${(x.amount / top) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function TargetBars({ rows }: { rows: ConsultantRow[] }) {
  const top = Math.max(1, ...rows.map((x) => Math.max(x.fees, x.target)));
  return (
    <ul className="space-y-3.5">
      {rows.map((x) => (
        <li key={x.id}>
          <div className="flex items-baseline justify-between gap-3 text-[14px]"><span className="min-w-0 truncate font-medium text-secondary">{x.name}</span><span className="shrink-0 tabular-nums text-gray-500">{x.target > 0 && `${Math.round((x.fees / x.target) * 100)}% of target`} <b className="ml-1.5 font-semibold text-secondary">{shortMoney(x.fees)}</b></span></div>
          <div className="relative mt-1.5 h-2 rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(x.fees / top) * 100}%` }} />
            {x.target > 0 && <span title={`Target ${money(x.target)}`} className="absolute -top-[3px] h-3.5 w-[3px] -translate-x-1/2 rounded-full bg-secondary ring-2 ring-white" style={{ left: `${(x.target / top) * 100}%` }} />}
          </div>
        </li>
      ))}
    </ul>
  );
}
