import type { Metadata } from "next";
import Link from "next/link";
import { BriefcaseBusiness, ChevronRight, CircleCheck, CircleSlash, Download, Eye, FolderOpen, Plus } from "lucide-react";
import { ListFilters } from "@/components/list-filters";
import { Refresh } from "@/components/refresh";
import { BarLink, Empty, headButton, Pager, rowButton, Screen, Showing, StatRow, TypeBadge, VacancyBadge } from "@/components/ui";
import { get, getMe, getOptions, oneOf, query, readSearch, whole } from "@/lib/api";
import { choices, day, jobTypes, sorts, statuses } from "@/lib/filters";
import { count, date, pay, plural, shortPay, workplace } from "@/lib/format";
import type { Page as PageOf, VacancyCounts, VacancyRow } from "@/lib/types";

export const metadata: Metadata = { title: "Vacancies" };

export default async function Page({ searchParams }: PageProps<"/vacancies">) {
  const [search, me, options] = await Promise.all([readSearch(searchParams, "q", "status", "type", "area", "who", "from", "to", "sort", "page"), getMe(), getOptions()]);
  const status = oneOf(search.status, [...statuses, "all"]) ?? "Open";
  const used = {
    q: search.q, type: oneOf(search.type, jobTypes), area: oneOf(search.area, options.areas), who: options.consultants.find((x) => String(x.id) === search.who)?.id.toString(),
    from: day(search.from), to: day(search.to), sort: oneOf(search.sort, Object.keys(sorts)), status: status === "Open" ? undefined : status,
  };
  const filter = { q: used.q, type: used.type, area: used.area, from: used.from, to: used.to, consultant: used.who };
  const list = { ...filter, sort: used.sort, status: status === "all" ? undefined : status };
  const [data, n] = await Promise.all([get<PageOf<VacancyRow>>(`/vacancies${query({ ...list, page: whole(search.page) })}`), get<VacancyCounts>(`/vacancies/counts${query(filter)}`)]);
  const total = n.open + n.filled + n.closed;
  const mayAdd = me.role !== "Resourcer";
  const file = `/vacancies/excel${query(list)}`;

  return (
    <Screen title="Vacancies" count={count(data.total)} text="Search, filter and open every job that clients gave to the team."
      actions={<><Refresh /><a href={file} download className={headButton()}><Download size={15} aria-hidden="true" />Export Excel</a>{mayAdd && <Link href="/vacancies/new" className={headButton(true)}><Plus size={16} strokeWidth={2.2} aria-hidden="true" />New vacancy</Link>}</>}
      phoneActions={<><BarLink href={file} download label="Export Excel" icon={<Download size={18} />} />{mayAdd && <BarLink href="/vacancies/new" label="New vacancy" primary icon={<Plus size={20} strokeWidth={2.2} />} />}</>}>
      <StatRow items={[
        { label: "Vacancies", short: "All", value: count(total), text: "match the filters", icon: <BriefcaseBusiness size={18} /> },
        { label: "Open", short: "Open", value: count(n.open), text: "need people", icon: <FolderOpen size={18} /> },
        { label: "Filled", short: "Filled", value: count(n.filled), text: total ? `${Math.round((n.filled / total) * 100)}% of all` : "none yet", icon: <CircleCheck size={18} /> },
        { label: "Closed", short: "Closed", value: count(n.closed), text: "without a placement", icon: <CircleSlash size={18} /> },
      ]} />
      <ListFilters what="vacancies" hint="Job title, client or reference" values={Object.fromEntries(Object.entries(used).map(([k, v]) => [k, v ?? ""]))}
        main={[{ name: "area", label: "Area", standard: "All areas", options: choices(options.areas) }, { name: "who", label: "Consultant", standard: "All consultants", options: options.consultants.map((x) => ({ value: String(x.id), label: x.name })) }]}
        more={[{ name: "type", label: "Job type", standard: "All types", options: choices(jobTypes) }, { name: "from", label: "Opened from" }, { name: "to", label: "Opened to" }, { name: "sort", label: "Sort by", standard: "Newest first", options: Object.entries(sorts).map(([value, label]) => ({ value, label })) }]}
        chips={{ name: "status", label: "Status", options: [{ value: "", label: "Open", count: n.open }, { value: "Filled", label: "Filled", count: n.filled }, { value: "Closed", label: "Closed", count: n.closed }, { value: "all", label: "All", count: total }] }} />

      <section className="results mt-5 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm max-lg:mt-3">
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-3.5 max-lg:hidden">
          <h2 className="text-[15px] font-semibold text-secondary">Vacancy records</h2>{data.total > 0 && <Showing page={data.pageNumber} size={data.pageSize} total={data.total} />}
        </div>
        {data.items.length === 0 ? <Empty title="No vacancies found" action={<Link href="/vacancies?status=all" className={headButton()}>Show all vacancies</Link>}>Nothing matches this search and these filters.</Empty> : (
          <>
            <div className="overflow-x-auto max-lg:hidden">
              <table className="data-table tight">
                <thead><tr><th>Reference</th><th>Vacancy</th><th>Client</th><th>Consultant</th><th>Pay</th><th className="max-[1439px]:hidden">Opened</th><th className="max-[1279px]:hidden">Candidates</th><th>Status</th><th className="!text-right">Actions</th></tr></thead>
                <tbody>
                  {data.items.map((x) => (
                    <tr key={x.id}>
                      <td><Link href={`/vacancies/${x.id}`} className="whitespace-nowrap font-semibold text-secondary transition-colors hover:text-primary">{x.reference}</Link></td>
                      <td><p title={x.title} className="max-w-[230px] truncate !text-[14px] !font-medium !text-gray-700">{x.title}</p><p className="mt-0.5 max-w-[230px] truncate !text-[13px] !text-gray-500">{x.location}, {workplace(x.workplace).toLowerCase()}</p></td>
                      <td><p title={x.client} className="max-w-[170px] truncate !text-[14px] !text-gray-700">{x.client}</p><p className="mt-0.5 max-w-[170px] truncate !text-[13px] !text-gray-500">{x.area}</p></td>
                      <td className="whitespace-nowrap">{x.consultant}</td>
                      <td className="whitespace-nowrap"><TypeBadge value={x.type} /><p title={pay(x.type, x.payFrom, x.payTo)} className="mt-1 whitespace-nowrap !text-[13px] !text-gray-500">{shortPay(x.type, x.payFrom, x.payTo)}</p></td>
                      <td className="whitespace-nowrap max-[1439px]:hidden">{date(x.openedOn)}</td>
                      <td className="tabular-nums max-[1279px]:hidden">{count(x.candidates)}</td>
                      <td><VacancyBadge value={x.status} /></td>
                      <td><span className="flex justify-end"><Link href={`/vacancies/${x.id}`} aria-label={`Open ${x.title}, ${x.reference}`} title="Open vacancy" className={rowButton}><Eye size={15} aria-hidden="true" /></Link></span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-gray-100 lg:hidden">
              {data.items.map((x) => (
                <li key={x.id}>
                  <Link href={`/vacancies/${x.id}`} className="flex items-center gap-2 py-3 pl-3.5 pr-2 active:bg-gray-50">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2"><span className="truncate text-[15px] font-semibold leading-5 text-secondary">{x.title}</span><VacancyBadge value={x.status} /></span>
                      <span className="mt-1 block truncate text-[14px] leading-5 text-gray-600">{x.client} · {x.location}</span>
                      <span className="mt-0.5 block truncate text-[13px] text-gray-500">{x.reference} · {pay(x.type, x.payFrom, x.payTo)} · {plural(x.candidates, "candidate")}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-gray-300" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            <Pager page={data.pageNumber} size={data.pageSize} total={data.total} href={(page) => `/vacancies${query({ ...used, page })}`} />
          </>
        )}
      </section>
    </Screen>
  );
}
