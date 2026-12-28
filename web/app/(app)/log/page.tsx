import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity } from "lucide-react";
import { DataTable } from "@/components/data-table";
import { ListFilters } from "@/components/list-filters";
import { Refresh } from "@/components/refresh";
import { Badge, Screen } from "@/components/ui";
import { get, getMe, oneOf, query, readSearch, whole } from "@/lib/api";
import { count, dateTime } from "@/lib/format";
import type { LogRow, Page as PageOf } from "@/lib/types";

export const metadata: Metadata = { title: "Activity Log" };

const areas = ["Vacancy", "Candidate", "Client", "Interview", "Invoice", "Account"] as const;
const pages: Record<string, string> = { Vacancy: "vacancies", Interview: "vacancies", Candidate: "candidates", Client: "clients", Invoice: "invoices" };

export default async function Page({ searchParams }: PageProps<"/log">) {
  const [search, me] = await Promise.all([readSearch(searchParams, "q", "area", "page"), getMe()]);
  if (me.role !== "Director") notFound();
  const area = oneOf(search.area, areas);
  const data = await get<PageOf<LogRow>>(`/log${query({ q: search.q, area, page: whole(search.page) })}`);
  const text = (x: LogRow) => (x.entityId && pages[x.area] ? <Link href={`/${pages[x.area]}/${x.entityId}`} className="font-medium text-secondary hover:text-primary hover:underline">{x.text}</Link> : <span className="font-medium text-secondary">{x.text}</span>);
  return (
    <Screen title="Activity Log" count={count(data.total)} text="Who changed what, and when. Lines are only added, never changed." actions={<Refresh />} phoneActions={<Refresh phone />}>
      <ListFilters what="activity" hint="Text or user name" values={{ q: search.q ?? "", area: area ?? "" }} chips={{ name: "area", label: "About", options: [{ value: "", label: "All" }, ...areas.map((x) => ({ value: x, label: x }))] }} />
      <DataTable title="Activity" data={data} href={(page) => `/log${query({ q: search.q, area, page })}`} empty={{ title: "No activity found", text: "Every change from now on appears here.", icon: <Activity size={20} /> }}
        columns={[{ name: "When", cell: (x) => <span className="whitespace-nowrap">{dateTime(x.atUtc)}</span> }, { name: "Who", cell: (x) => `@${x.userName}` }, { name: "About", cell: (x) => <Badge tone="neutral">{x.area}</Badge> }, { name: "What", cell: text }]}
        line={(x) => <div className="px-3.5 py-3"><p className="text-[14px] leading-5">{text(x)}</p><p className="mt-0.5 text-[13px] text-gray-500">@{x.userName} · {dateTime(x.atUtc)}</p></div>} />
    </Screen>
  );
}
