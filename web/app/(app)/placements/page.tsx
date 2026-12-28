import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, CircleCheck, FileClock, Handshake, Rocket } from "lucide-react";
import { DataTable, Two } from "@/components/data-table";
import { ListFilters } from "@/components/list-filters";
import { Refresh } from "@/components/refresh";
import { Avatar, Badge, Screen, StatRow, TypeBadge } from "@/components/ui";
import { get, getOptions, oneOf, query, readSearch, whole } from "@/lib/api";
import { count, date, money, today } from "@/lib/format";
import type { Page as PageOf, Placement, PlacementView } from "@/lib/types";

export const metadata: Metadata = { title: "Placements" };

const views: PlacementView[] = ["Starting", "Working", "Ending", "Finished"];

export default async function Page({ searchParams }: PageProps<"/placements">) {
  const [search, options] = await Promise.all([readSearch(searchParams, "q", "consultant", "view", "page"), getOptions()]);
  const filter = { q: search.q, consultant: options.consultants.find((x) => x.id === whole(search.consultant))?.id };
  const view = oneOf(search.view, views);
  const [data, n] = await Promise.all([get<PageOf<Placement>>(`/placements${query({ ...filter, view, page: whole(search.page) })}`), get<{ starting: number; working: number; ending: number; finished: number }>(`/placements/counts${query(filter)}`)]);
  const now = today();
  const total = n.starting + n.working + n.finished;
  const state = (x: Placement) => {
    if (x.startsOn > now) return <Badge tone="info">Starts soon</Badge>;
    if (!x.endsOn) return <Badge tone="success">Started</Badge>;
    if (x.endsOn < now) return <Badge tone="neutral">Finished</Badge>;
    return (Date.parse(x.endsOn) - Date.parse(now)) / 86_400_000 <= 30 ? <Badge tone="warning">Ends soon</Badge> : <Badge tone="success">Working</Badge>;
  };
  return (
    <Screen title="Placements" count={count(total)} text="People who got the job: who starts, who works on a contract, and which contract needs an extension." actions={<Refresh />} phoneActions={<Refresh phone />}>
      <StatRow items={[
        { label: "Starting soon", short: "Starting", value: count(n.starting), text: "signed, not started", icon: <Rocket size={18} /> }, { label: "On a contract", short: "Working", value: count(n.working), text: "working now", icon: <Handshake size={18} /> },
        { label: "Ending in 30 days", short: "Ending", value: count(n.ending), text: "ask for an extension", icon: <FileClock size={18} /> }, { label: "Finished", short: "Finished", value: count(n.finished), text: "started or ended", icon: <CircleCheck size={18} /> },
      ]} />
      <ListFilters what="placements" hint="Candidate, job title or client" values={{ q: search.q ?? "", consultant: String(filter.consultant ?? ""), view: view ?? "" }}
        main={[{ name: "consultant", label: "Consultant", standard: "All consultants", options: options.consultants.map((x) => ({ value: String(x.id), label: x.name })) }]}
        chips={{ name: "view", label: "Status", options: [{ value: "", label: "All", count: total }, { value: "Starting", label: "Starting", count: n.starting }, { value: "Working", label: "Working", count: n.working }, { value: "Ending", label: "Ending", count: n.ending }] }} />
      <DataTable title="Placement records" data={data} href={(page) => `/placements${query({ ...filter, view, page })}`} empty={{ title: "No placements found", text: "Nobody matches this search and these filters.", icon: <CalendarCheck size={20} /> }}
        columns={[
          { name: "Candidate", cell: (x) => <div className="flex items-center gap-2.5"><Avatar name={x.candidate} /><Two top={<Link href={`/candidates/${x.candidateId}`} className="hover:text-primary">{x.candidate}</Link>} bottom={x.consultant} max={170} /></div> },
          { name: "Job", cell: (x) => <Two top={<Link href={`/vacancies/${x.vacancyId}`} className="hover:text-primary">{x.title}</Link>} bottom={x.client} max={210} /> },
          { name: "Type", cell: (x) => <TypeBadge value={x.type} /> },
          { name: "Starts", cell: (x) => <span className="whitespace-nowrap">{date(x.startsOn)}</span> }, { name: "Ends", cell: (x) => <span className="whitespace-nowrap">{x.endsOn ? date(x.endsOn) : "Permanent"}</span> },
          { name: "Fee", right: true, cell: (x) => <b className="font-semibold tabular-nums">{money(x.fee)}</b> }, { name: "Status", cell: state },
        ]}
        line={(x) => <Link href={`/vacancies/${x.vacancyId}`} className="flex items-center gap-3 py-3 pl-3.5 pr-3 active:bg-gray-50"><Avatar name={x.candidate} /><span className="min-w-0 flex-1"><span className="flex justify-between gap-2"><span className="truncate text-[15px] font-semibold text-secondary">{x.candidate}</span>{state(x)}</span><span className="mt-0.5 block truncate text-[14px] text-gray-600">{x.title}, {x.client}</span><span className="block text-[13px] text-gray-500">{date(x.startsOn)}{x.endsOn && ` to ${date(x.endsOn)}`} · {money(x.fee)}</span></span></Link>} />
    </Screen>
  );
}
