import { TrendingDown, TrendingUp } from "lucide-react";
import { cx } from "@/lib/cx";

/** How a number compares with the period before. */
export function Change({ now, before, lessIsBetter = false }: { now: number | null; before?: number | null; lessIsBetter?: boolean }) {
  if (!now || !before) return <span className="text-gray-500">No earlier period</span>;
  const change = Math.round((now / before - 1) * 100);
  if (change === 0) return <span className="text-gray-500">Same as before</span>;
  const Icon = change > 0 ? TrendingUp : TrendingDown;
  return (
    <span title="Compared with the period before" className={cx("inline-flex items-center gap-1 font-semibold", change > 0 !== lessIsBetter ? "text-emerald-700" : "text-red-700")}>
      <Icon size={13} strokeWidth={2.2} aria-hidden="true" />{Math.abs(change)}% {change > 0 ? "more" : "less"}<span className="sr-only"> than the period before</span>
    </span>
  );
}
