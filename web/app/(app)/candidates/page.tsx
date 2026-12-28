import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, CircleCheck, Download, Eye, Hourglass, Upload, UserCheck, Users } from "lucide-react";
import { ListFilters } from "@/components/list-filters";
import { Refresh } from "@/components/refresh";
import { Avatar, Badge, BarLink, Empty, headButton, Pager, rowButton, Screen, Showing, StatRow } from "@/components/ui";
import { get, getMe, getOptions, oneOf, query, readSearch, whole } from "@/lib/api";
import { choices } from "@/lib/filters";
import { count, date, plural } from "@/lib/format";
import { CandidateForm } from "./candidate-form";
import type { Candidate, CandidateCounts, Page as PageOf } from "@/lib/types";

export const metadata: Metadata = { title: "Candidates" };

const State = ({ x }: { x: Candidate }) => (x.placed ? <Badge tone="success">Placed</Badge> : x.live > 0 ? <Badge tone="info">In {plural(x.live, "process", "processes")}</Badge> : <Badge tone="neutral">Available</Badge>);

export default async function Page({ searchParams }: PageProps<"/candidates">) {
  const [search, me, options] = await Promise.all([readSearch(searchParams, "q", "area", "skill", "state", "page"), getMe(), getOptions()]);
  const filter = { q: search.q, area: oneOf(search.area, options.areas), skill: options.skills.find((x) => x.id === whole(search.skill))?.id };
  const state = oneOf(search.state, ["Available", "InProcess", "Placed"]);
  const [data, n] = await Promise.all([get<PageOf<Candidate>>(`/candidates${query({ ...filter, state, page: whole(search.page) })}`), get<CandidateCounts>(`/candidates/counts${query(filter)}`)]);
  const total = n.available + n.inProcess + n.placed;
  const mayImport = me.role !== "Consultant";

  return (
    <Screen title="Candidates" count={count(data.total)} text="Everybody the team knows, and where they are in the process."
      actions={<><Refresh /><a href={`/candidates/excel${query({ ...filter, state })}`} download className={headButton()}><Download size={15} aria-hidden="true" />Export Excel</a>{mayImport && <Link href="/upload" className={headButton()}><Upload size={15} aria-hidden="true" />Import</Link>}<CandidateForm options={options} /></>}
      phoneActions={<><Refresh phone />{mayImport && <BarLink href="/upload" label="Import a list" icon={<Upload size={18} />} />}<CandidateForm options={options} phone /></>}>
      <StatRow items={[
        { label: "Candidates", short: "All", value: count(total), text: "match the filters", icon: <Users size={18} /> },
        { label: "Available", short: "Available", value: count(n.available), text: "free to put forward", icon: <UserCheck size={18} /> },
        { label: "In process", short: "In process", value: count(n.inProcess), text: "on an open vacancy", icon: <Hourglass size={18} /> },
        { label: "Placed", short: "Placed", value: count(n.placed), text: "found a job with us", icon: <CircleCheck size={18} /> },
      ]} />
      <ListFilters what="candidates" hint="Name, job title or email" values={{ q: search.q ?? "", area: filter.area ?? "", skill: String(filter.skill ?? ""), state: state ?? "" }}
        main={[{ name: "area", label: "Area", standard: "All areas", options: choices(options.areas) }, { name: "skill", label: "Skill", standard: "All skills", options: options.skills.map((x) => ({ value: String(x.id), label: x.name })) }]}
        chips={{ name: "state", label: "Status", options: [{ value: "", label: "All", count: total }, { value: "Available", label: "Available", count: n.available }, { value: "InProcess", label: "In process", count: n.inProcess }, { value: "Placed", label: "Placed", count: n.placed }] }} />

      <section className="results mt-5 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm max-lg:mt-3">
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-3.5 max-lg:hidden">
          <h2 className="text-[15px] font-semibold text-secondary">Candidate records</h2>{data.total > 0 && <Showing page={data.pageNumber} size={data.pageSize} total={data.total} />}
        </div>
        {data.items.length === 0 ? <Empty title="No candidates found" action={<Link href="/candidates" className={headButton()}>Clear filters</Link>}>Nobody matches this search and these filters.</Empty> : (
          <>
            <div className="overflow-x-auto max-lg:hidden">
              <table className="data-table min-w-[980px]">
                <thead><tr><th>Candidate</th><th>Job title</th><th>Area</th><th>Location</th><th>Added</th><th>Status</th><th className="!text-right">Actions</th></tr></thead>
                <tbody>
                  {data.items.map((x) => (
                    <tr key={x.id}>
                      <td><div className="flex items-center gap-2.5"><Avatar name={x.name} /><div className="min-w-0"><Link href={`/candidates/${x.id}`} className="block max-w-[230px] truncate text-[14px] font-semibold text-secondary hover:text-primary">{x.name}</Link><p className="mt-0.5 max-w-[230px] truncate !text-[13px] !text-gray-500">{x.email}</p></div></div></td>
                      <td>{x.jobTitle}</td><td>{x.area}</td><td>{x.location}</td><td className="whitespace-nowrap">{date(x.createdOn)}</td><td><State x={x} /></td>
                      <td><span className="flex justify-end"><Link href={`/candidates/${x.id}`} aria-label={`Open ${x.name}`} title="Open profile" className={rowButton}><Eye size={15} aria-hidden="true" /></Link></span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-gray-100 lg:hidden">
              {data.items.map((x) => (
                <li key={x.id}><Link href={`/candidates/${x.id}`} className="flex items-center gap-3 py-3 pl-3.5 pr-2 active:bg-gray-50">
                  <Avatar name={x.name} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2"><span className="truncate text-[15px] font-semibold leading-5 text-secondary">{x.name}</span><State x={x} /></span>
                    <span className="mt-0.5 block truncate text-[14px] text-gray-600">{x.jobTitle} · {x.location}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-gray-300" aria-hidden="true" />
                </Link></li>
              ))}
            </ul>
            <Pager page={data.pageNumber} size={data.pageSize} total={data.total} href={(page) => `/candidates${query({ ...filter, state, page })}`} />
          </>
        )}
      </section>
    </Screen>
  );
}
