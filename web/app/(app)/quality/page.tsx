import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, CircleCheck, Copy, Merge, Sparkles } from "lucide-react";
import { FormDialog } from "@/components/form";
import { Refresh } from "@/components/refresh";
import { Empty, Meter, Panel, Screen } from "@/components/ui";
import { get, getMe, readSearch } from "@/lib/api";
import { cx } from "@/lib/cx";
import { count, date, plural } from "@/lib/format";
import type { DuplicatePerson, QualityCheck } from "@/lib/types";
import { mergeCandidates } from "@/lib/work";

export const metadata: Metadata = { title: "Data Quality" };

export default async function Page({ searchParams }: PageProps<"/quality">) {
  const [search, me] = await Promise.all([readSearch(searchParams, "check"), getMe()]);
  if (me.role === "Consultant") notFound();
  const { checks, duplicates } = await get<{ checks: QualityCheck[]; duplicates: DuplicatePerson[][] }>("/quality");
  const chosen = checks.find((x) => x.key === search.check) ?? checks.find((x) => x.problems > 0);
  const rows = chosen ? await get<{ id: number; name: string; text: string }[]>(`/quality/${chosen.key}`) : [];
  const page = chosen?.key.startsWith("vacancy") ? "vacancies" : chosen?.key.startsWith("client") ? "clients" : "candidates";
  const score = Math.round((checks.reduce((sum, x) => sum + (x.total ? 1 - x.problems / x.total : 1), 0) / checks.length) * 100);
  return (
    <Screen title="Data Quality" text="Gaps and double records. A report is only as good as the data behind it." actions={<Refresh />} phoneActions={<Refresh phone />}>
      <div className="mt-5 grid items-start gap-3 max-lg:mt-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
        <Panel title="Checks" text={`${score}% complete over all checks`} icon={<Sparkles size={16} />} bodyClassName="">
          <ul className="divide-y divide-gray-100">
            {checks.map((x) => { const good = x.total ? Math.round((1 - x.problems / x.total) * 100) : 100; return (
              <li key={x.key}><Link href={`/quality?check=${x.key}`} scroll={false} aria-current={x.key === chosen?.key ? "true" : undefined} className={cx("flex items-center gap-3 px-4 py-3 transition-colors hover:bg-primary/[0.03] sm:px-5", x.key === chosen?.key && "bg-primary/[0.05]")}>
                <span className="min-w-0 flex-1"><span className="flex items-baseline justify-between gap-2"><span className="text-[14px] font-semibold text-secondary">{x.name}</span><span className={cx("shrink-0 text-[14px] font-semibold tabular-nums", x.problems ? "text-amber-700" : "text-emerald-700")}>{count(x.problems)}</span></span><span className="mb-1.5 flex justify-between gap-2 text-[13px] text-gray-500"><span>{x.text}</span><span>{good}% good</span></span><Meter percent={good} /></span>
                <ChevronRight size={16} className="shrink-0 text-gray-300" aria-hidden="true" />
              </Link></li>
            ); })}
          </ul>
        </Panel>
        <Panel title={chosen?.name ?? "Records"} text={chosen && chosen.problems > 50 ? "The first 50" : undefined} icon={<CircleCheck size={16} />} bodyClassName="">
          {rows.length === 0 ? <Empty icon={<CircleCheck size={20} />} title="Nothing to fix">Every record passes this check.</Empty> : (
            <ul className="max-h-[470px] divide-y divide-gray-100 overflow-y-auto">{rows.map((x) => <li key={x.id}><Link href={`/${page}/${x.id}`} className="group flex items-center gap-3 px-4 py-2.5 hover:bg-primary/[0.03] sm:px-5"><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold text-secondary">{x.name}</span><span className="block truncate text-[13px] text-gray-500">{x.text}</span></span><span className="text-[13px] font-semibold text-primary">Fix</span></Link></li>)}</ul>
          )}
        </Panel>
      </div>
      <Panel className="mt-4 max-lg:mt-3" title="Possible double records" text="The same name or the same phone number" icon={<Copy size={16} />} bodyClassName="">
        {duplicates.length === 0 ? <Empty icon={<CircleCheck size={20} />} title="No double records">Every person is in the system once.</Empty> : (
          <ul className="divide-y divide-gray-200">
            {duplicates.map((group) => (
              <li key={group[0].id} className="grid gap-3 px-4 py-4 sm:px-5 lg:grid-cols-2">
                {group.map((x) => { const others = group.filter((o) => o.id !== x.id); return (
                  <div key={x.id} className="flex items-start justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3.5">
                    <div className="min-w-0 text-[13px] leading-5 text-gray-500"><Link href={`/candidates/${x.id}`} className="text-[14px] font-semibold text-secondary hover:text-primary">{x.name}</Link><p className="truncate">{x.jobTitle}, {x.location}</p><p className="truncate">{x.email}</p><p>{x.phone ?? "No phone"} · added {date(x.createdOn)} · {plural(x.vacancies, "vacancy", "vacancies")}</p></div>
                    {others.length === 1 && <FormDialog trigger={{ label: "Keep this one", name: `Keep the record of ${x.name} with ${x.email}`, look: "small", icon: <Merge size={14} aria-hidden="true" /> }} icon={<Merge size={20} />} title={`Join the two records of ${x.name}?`} text={`Keeps ${x.email}. The vacancies, notes, tasks, skills and CV of ${others[0].email} move over, then that record is deleted. This cannot be undone.`} submit="Join records" success="The two records are now one." action={mergeCandidates.bind(null, x.id, others[0].id)} />}
                  </div>
                ); })}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Screen>
  );
}
