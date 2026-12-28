"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { cx } from "@/lib/cx";
import { Spinner } from "./ui";

type Choice = { value: string; label: string };
export type FilterField = { name: string; label: string; options?: Choice[]; /** What it is when nobody has chosen. */ standard?: string };
type Props = {
  what: string; hint: string; values: Record<string, string>;
  main?: FilterField[]; more?: FilterField[];
  chips: { name: string; label: string; options: (Choice & { count?: number })[] };
};

/** Search, filters and status buttons above a list. The address holds every choice, so Back, reload and a shared link work. */
export function ListFilters({ what, hint, values, main = [], more = [], chips }: Props) {
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState(values);
  const [shown, setShown] = useState(values);
  const [showMore, setShowMore] = useState(more.some((x) => values[x.name]));
  const [showPanel, setShowPanel] = useState(false);
  // The address changed (Back, a status button, Clear): show what is really applied.
  if (JSON.stringify(shown) !== JSON.stringify(values)) { setShown(values); setDraft(values); }

  const go = (next: Record<string, string>) => start(() => {
    const used = Object.entries(next).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v);
    router.push(used.length ? `${path}?${new URLSearchParams(used)}` : path, { scroll: false });
  });
  const submit = (e: FormEvent) => { e.preventDefault(); setShowPanel(false); go(draft); };
  const change = (name: string, value: string) => setDraft((x) => ({ ...x, [name]: value }));
  const clear = () => { setShowMore(false); setShowPanel(false); setDraft({}); go({}); };
  const active = [...main, ...more].filter((x) => values[x.name]).length;
  const activeMore = more.filter((x) => values[x.name]).length;
  const canClear = Object.values(values).some(Boolean) || Object.values(draft).some(Boolean);

  const field = (x: FilterField) => (
    <label key={x.name} className="block min-w-0">
      <span className="form-label">{x.label}</span>
      {x.options
        ? <select value={draft[x.name] ?? ""} onChange={(e) => change(x.name, e.target.value)} className="form-select adm-input"><option value="">{x.standard}</option>{x.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        : <input type="date" value={draft[x.name] ?? ""} onChange={(e) => change(x.name, e.target.value)} className="form-input adm-input" />}
    </label>
  );
  const buttons = (
    <div className="flex items-center gap-2">
      <button type="submit" disabled={pending} className="btn btn-primary h-11 max-lg:flex-1">{pending && <Spinner />}Apply Filters</button>
      <button type="button" disabled={!canClear || pending} onClick={clear} className="btn h-11 border-gray-200 bg-white text-gray-500 hover:bg-gray-50 hover:text-secondary max-lg:flex-1">Clear</button>
    </div>
  );

  return (
    <form role="search" aria-label={`Filter ${what}`} onSubmit={submit} data-busy={pending ? "" : undefined} className="mt-5 rounded-xl border border-gray-200 bg-white p-4 shadow-sm max-lg:mt-3 max-lg:p-3">
      <div className="flex items-end gap-3 max-lg:gap-2">
        <label className="min-w-0 flex-1">
          <span className="form-label max-lg:sr-only">Search {what}</span>
          <span className="relative block">
            <Search size={16} strokeWidth={2} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input type="search" name="q" maxLength={80} enterKeyHint="search" value={draft.q ?? ""} onChange={(e) => change("q", e.target.value)} placeholder={hint} className="form-input adm-input !pl-10" />
          </span>
        </label>
        {(main.length > 0 || more.length > 0) && (
          <button type="button" aria-expanded={showPanel} onClick={() => setShowPanel((x) => !x)} data-variant="secondary" className={cx("adm-btn lg:!hidden", (showPanel || active > 0) && "!border-primary/30 !bg-primary/[0.08] !text-primary")}>
            <SlidersHorizontal size={17} strokeWidth={2} aria-hidden="true" />Filters{active > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[12px] text-white">{active}</span>}
          </button>
        )}
        <div className="grid shrink-0 gap-3 max-lg:hidden" style={{ gridTemplateColumns: `repeat(${main.length}, 200px)` }}>{main.map(field)}</div>
        <div className="shrink-0 max-lg:hidden">{buttons}</div>
      </div>

      {showPanel && <div className="fade-in mt-3 grid grid-cols-2 gap-3 border-t border-gray-100 pt-3 lg:hidden">{[...main, ...more].map(field)}<div className="col-span-2">{buttons}</div></div>}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {more.length > 0 && (
          <button type="button" aria-expanded={showMore} onClick={() => setShowMore((x) => !x)} className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline max-lg:hidden">
            {showMore ? "Hide filters" : "More filters"}{activeMore > 0 && <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[12px]">{activeMore}</span>}
          </button>
        )}
        <div role="group" aria-label={chips.label} className="ml-auto flex flex-wrap items-center gap-1.5 max-lg:hidden">
          <span className="mr-1 text-[13px] font-medium text-gray-500">{chips.label}</span>
          {chips.options.map((x) => {
            const on = (values[chips.name] ?? "") === x.value;
            return (
              <button key={x.value} type="button" aria-pressed={on} disabled={pending} onClick={() => go({ ...values, [chips.name]: x.value })}
                className={cx("inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold", on ? "border-primary bg-primary text-white" : "border-gray-200 bg-white text-gray-600 hover:border-primary/40 hover:text-primary")}>
                {x.label}{x.count !== undefined && <span className={cx("tabular-nums", on ? "text-white/80" : "text-gray-500")}>{x.count.toLocaleString("en-GB")}</span>}
              </button>
            );
          })}
        </div>
        <div role="group" aria-label={chips.label} className="adm-seg w-full lg:!hidden" data-full="">
          {chips.options.map((x) => <button key={x.value} type="button" aria-checked={(values[chips.name] ?? "") === x.value} role="radio" disabled={pending} onClick={() => go({ ...values, [chips.name]: x.value })} className="adm-seg-item !px-2.5">{x.label}</button>)}
        </div>
      </div>
      {showMore && <div className="fade-in mt-3 grid grid-cols-4 gap-3 border-t border-gray-100 pt-3 max-lg:hidden">{more.map(field)}</div>}
    </form>
  );
}
