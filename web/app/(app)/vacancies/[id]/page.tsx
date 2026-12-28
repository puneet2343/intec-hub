import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BriefcaseBusiness, CalendarDays, CircleX, FileText, Pencil, PoundSterling, RotateCcw, Sparkles } from "lucide-react";
import { ActionButton, FormDialog, TextField } from "@/components/form";
import { InterviewItem } from "@/components/interview";
import { AddTask, Notes } from "@/components/notes";
import { Refresh } from "@/components/refresh";
import { BarLink, Empty, Fact, Field, headButton, Notice, Panel, Screen, TypeBadge, VacancyBadge } from "@/components/ui";
import { ApiError, get, getMe, getOptions, readSearch, whole } from "@/lib/api";
import { count, date, money, pay, plural, workplace } from "@/lib/format";
import type { Interview, Match, Vacancy } from "@/lib/types";
import { closeVacancy, reopenVacancy } from "@/lib/work";
import { Board, Matches, PutForward } from "./board";

export const metadata: Metadata = { title: "Vacancy" };

export default async function Page({ params, searchParams }: PageProps<"/vacancies/[id]">) {
  const id = whole((await params).id);
  if (!id) notFound();
  const [search, v, me, options, interviews, matches] = await Promise.all([
    readSearch(searchParams, "new"), load(id), getMe(), getOptions(), get<Interview[]>(`/interviews?vacancy=${id}`).catch(gone), get<Match[]>(`/vacancies/${id}/matches`).catch(gone),
  ]);
  const now = new Date().toISOString();
  const open = v.status === "Open";
  const live = v.cards.filter((x) => x.stage !== "Rejected" && x.stage !== "Placed").length;
  const placed = v.cards.find((x) => x.stage === "Placed");
  const add = (phone: boolean) => v.canSubmit && <PutForward vacancyId={v.id} area={v.area} phone={phone} />;
  const more = (
    <>
      <AddTask on="Vacancy" id={v.id} name={v.title} team={options.team} me={me.id} look="small" />
      {v.canEdit && open && <FormDialog trigger={{ label: "Close", look: "small", danger: true, name: "Close this vacancy", icon: <CircleX size={14} aria-hidden="true" /> }} tone="danger" icon={<CircleX size={20} />} title="Close this vacancy?" text="Everybody still in it is rejected and planned interviews are cancelled. You can open the vacancy again later." submit="Close vacancy" success="The vacancy is closed." action={closeVacancy.bind(null, v.id)}>
        <TextField data-first="" label="Why" name="reason" wide required minLength={3} maxLength={200} placeholder="For example the client filled it internally" /></FormDialog>}
      {v.canEdit && v.status === "Closed" && <ActionButton label="Open again" look="small" icon={<RotateCcw size={14} aria-hidden="true" />} success="The vacancy is open again." action={reopenVacancy.bind(null, v.id)} />}
    </>
  );

  return (
    <Screen title={v.title} meta={`${v.reference} · ${v.client}`} back={{ href: "/vacancies", label: "Back to vacancies" }} phoneActions={<>{v.canEdit && open && <BarLink href={`/vacancies/${v.id}/edit`} label="Change vacancy" icon={<Pencil size={17} />} />}{add(true)}</>}
      head={
        <>
          <Link href="/vacancies" className="inline-flex items-center gap-1.5 text-[14px] font-medium text-gray-500 transition-colors hover:text-primary"><ArrowLeft size={15} aria-hidden="true" />Back to vacancies</Link>
          <div className="mt-3 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5"><h1 className="font-heading text-[24px] font-bold tracking-[-0.03em] text-secondary">{v.title}</h1><VacancyBadge value={v.status} /><TypeBadge value={v.type} /></div>
              <p className="mt-1 text-[14px] text-gray-500"><b className="font-semibold text-gray-700">{v.reference}</b> • <Link href={`/clients/${v.clientId}`} className="hover:text-primary hover:underline">{v.client}</Link>, {v.industry}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2 print:hidden"><Refresh />{v.canEdit && open && <Link href={`/vacancies/${v.id}/edit`} className={headButton()}><Pencil size={14} aria-hidden="true" />Change</Link>}{add(false)}</div>
          </div>
        </>
      }>
      {search.new === "changed" && <Notice tone="success" className="mt-4 max-lg:mb-3 max-lg:mt-0">The changes are saved.</Notice>}
      {search.new === "1" && v.cards.length === 0 && <Notice tone="success" className="mt-4 max-lg:mb-3 max-lg:mt-0">The vacancy is saved and open. Now put the first candidate forward.</Notice>}
      <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm max-lg:mt-0">
        <div className="mb-3 flex items-center gap-2 lg:hidden"><VacancyBadge value={v.status} /><TypeBadge value={v.type} /></div>
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-primary text-white shadow-sm max-lg:hidden" aria-hidden="true"><BriefcaseBusiness size={24} strokeWidth={1.8} /></span>
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-2.5 lg:grid-cols-4">
            <Fact label="Pay" value={pay(v.type, v.payFrom, v.payTo)} />
            <Fact label="Consultant" value={v.consultant} />
            <Fact label="In process now" value={plural(live, "candidate")} />
            <Fact label={placed ? "Fee" : "Expected fee"} value={money(placed?.fee ?? v.expectedFee)} />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 print:hidden">
          <p className="mr-auto min-w-0 text-[13px] text-gray-500">{v.closedReason ? `Closed: ${v.closedReason}` : v.skills.length ? <>Needs <b className="font-semibold text-gray-700">{v.skills.map((x) => x.name).join(", ")}</b></> : "No skills yet, so nobody can be matched."}</p>{more}
        </div>
      </div>
      <div className="mt-4 grid items-start gap-3 lg:gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
        <div className="min-w-0 space-y-3 lg:space-y-4">
          <Board vacancy={v} />
          <Panel title="Interviews" icon={<CalendarDays size={16} />} bodyClassName="">
            {interviews.length === 0 ? <Empty icon={<CalendarDays size={20} />} title="No interviews yet">Use the calendar button next to a candidate to plan the first one.</Empty>
              : <ul className="divide-y divide-gray-100">{interviews.map((x) => <li key={x.id} className="px-4 py-3 sm:px-5"><InterviewItem x={x} now={now} /></li>)}</ul>}
          </Panel>
          <Notes on="Vacancy" id={v.id} />
        </div>
        <div className="min-w-0 space-y-3 lg:space-y-4">
          {open && matches.length > 0 && <Panel title="Best matches" text="By skills, job title and place" icon={<Sparkles size={16} />} bodyClassName=""><Matches vacancyId={v.id} people={matches.slice(0, 5)} canAdd={v.canSubmit} /></Panel>}
          <Panel title="Vacancy details" icon={<FileText size={16} />}>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Field label="Client">{v.client}</Field><Field label="Industry">{v.industry}</Field>
              <Field label="Area">{v.area}</Field><Field label="Location">{v.location}, {workplace(v.workplace).toLowerCase()}</Field>
              <Field label="Opened">{date(v.openedOn)}</Field><Field label={v.status === "Filled" ? "Filled" : "Closed"}>{v.closedOn ? date(v.closedOn) : "Not yet"}</Field>
              {v.months !== null && <><Field label="Length">{plural(v.months, "month")}</Field><Field label="IR35">{v.outsideIr35 ? "Outside" : "Inside"}</Field></>}
            </div>
            {v.description && <p className="mt-4 whitespace-pre-line break-words border-t border-gray-100 pt-3 text-[14px] leading-5 text-gray-600">{v.description}</p>}
          </Panel>
          <Panel title="Fee" icon={<PoundSterling size={16} />}>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Field label="Pay range">{pay(v.type, v.payFrom, v.payTo)}</Field><Field label="Expected fee">{money(v.expectedFee)}</Field>
              <Field label="Agreed pay">{placed?.agreedPay ? money(placed.agreedPay) : "Not agreed yet"}</Field><Field label="Fee earned">{placed?.fee ? money(placed.fee) : "None yet"}</Field>
            </div>
            <p className="mt-4 border-t border-gray-100 pt-3 text-[13px] leading-5 text-gray-500">{count(v.cards.length)} put forward in total. The expected fee uses the middle of the pay range.</p>
          </Panel>
        </div>
      </div>
    </Screen>
  );
}

async function load(id: number) {
  try {
    return await get<Vacancy>(`/vacancies/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}

/** The vacancy itself decides if the page exists. Without it, the lists around it are simply empty. */
const gone = (error: unknown) => { if (error instanceof ApiError && error.status === 404) return []; throw error; };
