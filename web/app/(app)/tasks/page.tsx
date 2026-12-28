import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, CircleCheckBig, Clock, Hourglass, TriangleAlert } from "lucide-react";
import { AddTask } from "@/components/notes";
import { Refresh } from "@/components/refresh";
import { Empty, Pager, Screen, Showing, StatRow } from "@/components/ui";
import { WhoSelect } from "@/components/who-select";
import { get, getMe, getOptions, oneOf, query, readSearch, whole } from "@/lib/api";
import { cx } from "@/lib/cx";
import { count, today } from "@/lib/format";
import type { Page as PageOf, Task, TaskCounts } from "@/lib/types";
import { TaskItem } from "./task-item";

export const metadata: Metadata = { title: "Tasks" };

const views = ["Overdue", "Today", "Later", "Done"] as const;

export default async function Page({ searchParams }: PageProps<"/tasks">) {
  const [search, me, options] = await Promise.all([readSearch(searchParams, "view", "who", "page"), getMe(), getOptions()]);
  const who = search.who === "all" ? undefined : (options.team.find((x) => x.id === whole(search.who))?.id ?? me.id);
  const view = oneOf(search.view, views);
  const [data, n] = await Promise.all([get<PageOf<Task>>(`/tasks${query({ view, assignee: who, page: whole(search.page) })}`), get<TaskCounts>(`/tasks/counts${query({ assignee: who })}`)]);
  const now = today();
  const open = n.overdue + n.today + n.later;
  const tabs: [string, string, number][] = [["", "Open", open], ["Overdue", "Overdue", n.overdue], ["Today", "Today", n.today], ["Later", "Later", n.later], ["Done", "Done", n.done]];
  const link = (v: string) => `/tasks${query({ view: v, who: search.who })}`;
  return (
    <Screen title="Tasks" count={count(open)} text="What must be done, by whom and until when." actions={<><Refresh /><AddTask team={options.team} me={me.id} look="primary" /></>} phoneActions={<><Refresh phone /><AddTask team={options.team} me={me.id} look="barPrimary" /></>}>
      <StatRow items={[
        { label: "Overdue", short: "Overdue", value: count(n.overdue), text: "should be done", icon: <TriangleAlert size={18} /> }, { label: "Today", short: "Today", value: count(n.today), text: "due today", icon: <Clock size={18} /> },
        { label: "Later", short: "Later", value: count(n.later), text: "planned", icon: <Hourglass size={18} /> }, { label: "Done", short: "Done", value: count(n.done), text: "finished", icon: <CircleCheckBig size={18} /> },
      ]} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 max-lg:mt-3">
        <nav aria-label="Tasks" className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] max-lg:w-full">
          {tabs.map(([v, label, number]) => <Link key={label} href={link(v)} scroll={false} aria-current={(view ?? "") === v ? "page" : undefined} className={cx("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold max-lg:h-11", (view ?? "") === v ? "border-primary bg-primary text-white hover:text-white" : "border-gray-200 bg-white text-gray-600 hover:border-primary/40 hover:text-primary")}>{label}<span className={(view ?? "") === v ? "text-white/80" : "text-gray-500"}>{count(number)}</span></Link>)}
        </nav>
        <WhoSelect who={who ? String(who) : "all"} people={options.team} all="Everybody" />
      </div>
      <section className="results mt-4 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm max-lg:mt-3">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3.5 max-lg:hidden"><h2 className="flex items-center gap-2 text-[15px] font-semibold text-secondary"><CalendarClock size={16} className="text-primary" aria-hidden="true" />{view === "Done" ? "Finished tasks" : "Tasks to do"}</h2>{data.total > 0 && <Showing page={data.pageNumber} size={data.pageSize} total={data.total} />}</div>
        {data.items.length === 0 ? <Empty icon={<CircleCheckBig size={20} />} title="Nothing here">{view === "Done" ? "Finished tasks appear here." : "No task is waiting. Add one when something comes up."}</Empty> : (
          <><ul className="divide-y divide-gray-100">{data.items.map((x) => <TaskItem key={x.id} x={x} today={now} showWho={!who} />)}</ul>
            {data.total > data.pageSize && <Pager page={data.pageNumber} size={data.pageSize} total={data.total} href={(page) => `/tasks${query({ view, who: search.who, page })}`} />}</>
        )}
      </section>
    </Screen>
  );
}
