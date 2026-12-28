import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, ChevronRight, History, Mail, ShieldOff, UserRound } from "lucide-react";
import { FormDialog } from "@/components/form";
import { InterviewItem } from "@/components/interview";
import { AddTask, Notes } from "@/components/notes";
import { Avatar, Badge, Empty, Fact, Field, headButton, Panel, Screen, StageBadge } from "@/components/ui";
import { ApiError, get, getMe, getOptions, whole } from "@/lib/api";
import { count, date } from "@/lib/format";
import { stateName, stateTone } from "@/lib/state";
import { DEMO } from "@/lib/demo";
import type { CandidateDetail, Interview } from "@/lib/types";
import { eraseCandidate } from "@/lib/work";
import { CandidateForm } from "../candidate-form";
import { CvPanel } from "./cv-panel";

export const metadata: Metadata = { title: "Candidate" };

export default async function Page({ params }: PageProps<"/candidates/[id]">) {
  const id = whole((await params).id);
  if (!id) notFound();
  const [c, me, options, interviews] = await Promise.all([load(id), getMe(), getOptions(), get<Interview[]>(`/interviews?candidate=${id}`)]);
  const now = new Date().toISOString();
  const manager = me.role === "Director" || me.role === "Operations";
  const live = c.history.filter((x) => x.stage !== "Rejected" && x.stage !== "Placed").length;
  const badge = <Badge tone={stateTone[c.state]}>{stateName[c.state]}</Badge>;
  return (
    <Screen title={c.name} meta={c.jobTitle} back={{ href: "/candidates", label: "Back to candidates" }} phoneActions={!c.erased && <><a href={`mailto:${c.email}`} aria-label={`Write to ${c.name}`} className="adm-icon-btn"><Mail size={18} aria-hidden="true" /></a><CandidateForm options={options} candidate={c} phone /></>}
      head={
        <>
          <Link href="/candidates" className="inline-flex items-center gap-1.5 text-[14px] font-medium text-gray-500 transition-colors hover:text-primary"><ArrowLeft size={15} aria-hidden="true" />Back to candidates</Link>
          <div className="mt-3 flex items-start justify-between gap-4">
            <div className="min-w-0"><div className="flex items-center gap-2.5"><h1 className="font-heading text-[24px] font-bold tracking-[-0.03em] text-secondary">{c.name}</h1>{badge}</div><p className="mt-1 text-[14px] text-gray-500">{c.jobTitle} • {c.location}</p></div>
            {!c.erased && <div className="flex shrink-0 items-center gap-2"><a href={`mailto:${c.email}`} className={headButton()}><Mail size={15} aria-hidden="true" />Write an email</a><CandidateForm options={options} candidate={c} /></div>}
          </div>
        </>
      }>
      <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm max-lg:mt-0">
        <div className="flex items-center gap-4 max-lg:flex-col max-lg:items-stretch">
          <div className="flex items-center gap-3"><Avatar name={c.name} big /><span className="lg:hidden">{badge}</span></div>
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-2.5 lg:grid-cols-4">
            <Fact label="Can start from" value={c.availableFrom ? date(c.availableFrom) : "Not asked yet"} /><Fact label="In process now" value={count(live)} /><Fact label="Put forward" value={count(c.history.length)} /><Fact label="Added" value={date(c.createdOn)} />
          </div>
        </div>
        {!c.erased && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 print:hidden">
            <ul aria-label="Skills" className="mr-auto flex min-w-0 flex-wrap gap-1.5">{c.skills.length === 0 ? <li className="text-[13px] text-gray-500">No skills yet, so matching cannot find this person.</li> : c.skills.map((x) => <li key={x.id}><Link href={`/candidates?skill=${x.id}`} title={`Everybody with ${x.name}`} className="inline-flex rounded-full bg-primary/[0.08] px-2.5 py-1 text-[13px] font-semibold text-primary hover:bg-primary/[0.14]">{x.name}</Link></li>)}</ul>
            <AddTask on="Candidate" id={c.id} name={c.name} team={options.team} me={me.id} look="small" />
            {manager && live === 0 && <FormDialog trigger={{ label: "Erase", look: "small", danger: true, name: `Erase the personal data of ${c.name}`, icon: <ShieldOff size={14} aria-hidden="true" /> }} tone="danger" icon={<ShieldOff size={20} />} title={`Erase ${c.name}?`} text="For a person who asks to be forgotten. Name, contact details, skills, CV and notes are removed for good. Old placements stay in the numbers without a name." submit="Erase for good" success="The personal data is erased." action={eraseCandidate.bind(null, c.id)} />}
          </div>
        )}
      </div>
      <div className="mt-4 grid items-start gap-3 lg:gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
        <div className="min-w-0 space-y-3 lg:space-y-4">
        <Panel title="History" text="Every vacancy this person was put forward for" icon={<History size={16} />} bodyClassName="">
          {c.history.length === 0 ? <Empty icon={<History size={20} />} title="Not put forward yet">Open a vacancy and choose this person there.</Empty> : (
            <ul className="divide-y divide-gray-100">
              {c.history.map((x) => (
                <li key={x.vacancyId}><Link href={`/vacancies/${x.vacancyId}`} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-primary/[0.03] sm:px-5">
                  <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold text-secondary">{x.title}</span><span className="block truncate text-[13px] text-gray-500">{x.reference} · {x.client}</span><span className="block text-[13px] text-gray-500">Put forward {date(x.submittedOn)}{x.changedOn !== x.submittedOn && `, last change ${date(x.changedOn)}`}</span></span>
                  <StageBadge value={x.stage} /><ChevronRight size={16} className="shrink-0 text-gray-300 group-hover:text-primary" aria-hidden="true" />
                </Link></li>
              ))}
            </ul>
          )}
        </Panel>
        {interviews.length > 0 && <Panel title="Interviews" icon={<CalendarDays size={16} />} bodyClassName=""><ul className="divide-y divide-gray-100">{interviews.toReversed().map((x) => <li key={x.id} className="px-4 py-3 sm:px-5"><InterviewItem x={x} now={now} about="vacancy" /></li>)}</ul></Panel>}
        {!c.erased && <Notes on="Candidate" id={c.id} />}
        </div>
        <div className="min-w-0 space-y-3 lg:space-y-4">
        {!c.erased && <CvPanel id={c.id} cv={c.cv} maxMb={DEMO ? 1 : 4} />}
        <Panel title="Details" icon={<UserRound size={16} />}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
            <Field label="Email"><a href={`mailto:${c.email}`} className="text-primary hover:underline">{c.email}</a></Field><Field label="Phone">{c.phone ? <a href={`tel:${c.phone.replaceAll(" ", "")}`} className="text-primary hover:underline">{c.phone}</a> : "Not known"}</Field><Field label="Job title">{c.jobTitle}</Field>
            <Field label="Area">{c.area}</Field><Field label="Location">{c.location}</Field><Field label="How added">{c.fromUpload ? "Imported from a file" : "Added by the team"}</Field>
          </div>
          {c.summary && <p className="mt-4 whitespace-pre-line border-t border-gray-100 pt-3 text-[14px] leading-5 text-gray-600">{c.summary}</p>}
        </Panel>
        </div>
      </div>
    </Screen>
  );
}

async function load(id: number) {
  try {
    return await get<CandidateDetail>(`/candidates/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
