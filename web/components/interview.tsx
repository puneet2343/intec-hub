"use client";

import Link from "next/link";
import { CalendarClock, CalendarPlus, CalendarX, MapPin, Phone, Star, Video } from "lucide-react";
import { cx } from "@/lib/cx";
import { addDays, dayOf, interviewKind, plural, shortWeekday, time, today } from "@/lib/format";
import type { Interview } from "@/lib/types";
import { cancelInterview, finishInterview, moveInterview, planInterview } from "@/lib/work";
import { AreaField, FormDialog, SelectField, TextField } from "./form";
import { Badge } from "./ui";

const lengths = [30, 45, 60, 90, 120];
const icons = { Phone, Video, InPerson: MapPin };

function Slot({ x }: { x?: Interview }) {
  const now = today();
  return (
    <>
      <TextField data-first="" label="Day" name="day" type="date" required min={now} max={addDays(now, 364)} defaultValue={x ? dayOf(x.startsAtUtc) : addDays(now, 1)} />
      <TextField label="Time" hint="UK time" name="time" type="time" required defaultValue={x ? time(x.startsAtUtc) : "10:00"} />
      <SelectField label="Kind" name="kind" defaultValue={x?.kind ?? "Video"} options={Object.entries(interviewKind).map(([value, label]) => ({ value, label }))} />
      <SelectField label="Length" name="minutes" defaultValue={x?.minutes ?? 60} options={lengths.map((m) => ({ value: m, label: `${m} minutes` }))} />
      <TextField label="Link, number or address" name="place" maxLength={200} wide defaultValue={x?.place ?? ""} placeholder="Meeting link" />
    </>
  );
}

export const PlanInterview = ({ submission, name, compact }: { submission: number; name: string; compact?: boolean }) => (
  <FormDialog trigger={{ label: compact ? "Plan an interview" : "Interview", name: `Plan an interview with ${name}`, look: compact ? "row" : "small", icon: <CalendarPlus size={15} aria-hidden="true" />, className: compact ? "!h-9 !w-9 !rounded-lg max-lg:!h-11 max-lg:!w-11 max-lg:!rounded-full" : undefined }}
    icon={<CalendarPlus size={20} />} title={`Interview with ${name}`} text="A candidate who was only submitted moves to interview at the same time." submit="Plan interview" success={`The interview with ${name} is planned.`} action={planInterview.bind(null, submission)}><Slot /></FormDialog>
);

const Stars = ({ value }: { value: number }) => (
  <span className="inline-flex shrink-0 gap-0.5" role="img" aria-label={`${value} of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={14} aria-hidden="true" className={n <= value ? "fill-amber-400 text-amber-500" : "text-gray-300"} />)}</span>
);

function RatingField() {
  return (
    <fieldset className="sm:col-span-2"><legend className="mb-1.5 text-[13px] font-semibold text-secondary">How did it go?<span className="ml-0.5 text-red-600" aria-hidden="true">*</span></legend>
      <div className="grid grid-cols-5 gap-1.5">
        {["Poor", "Weak", "Okay", "Good", "Great"].map((label, i) => (
          <label key={label} className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white text-[13px] font-semibold text-gray-600 hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary/[0.07] has-[:checked]:text-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30">
            <input type="radio" name="rating" value={i + 1} required className="sr-only" /><span className="flex items-center gap-0.5"><Star size={14} aria-hidden="true" />{i + 1}</span>{label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Everything about one interview, with the buttons that make sense now. */
export function InterviewItem({ x, now, about = "candidate", day = true }: { x: Interview; /** The moment the page was loaded. */ now: string; about?: "candidate" | "vacancy"; day?: boolean }) {
  const Icon = icons[x.kind];
  const started = x.startsAtUtc <= now;
  const link = x.place && /^https?:\/\//.test(x.place) ? x.place : null;
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2.5">
      <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-lg", x.status === "Cancelled" ? "bg-gray-100 text-gray-400" : "bg-primary/[0.07] text-primary")}><Icon size={18} aria-hidden="true" /></span>
      <div className="min-w-[180px] flex-1">
        <p className="text-[14px] font-semibold leading-5 text-secondary">{day && `${shortWeekday(dayOf(x.startsAtUtc))}${x.startsAtUtc.slice(0, 4) === now.slice(0, 4) ? "" : ` ${x.startsAtUtc.slice(0, 4)}`}, `}{time(x.startsAtUtc)} · {about === "candidate" ? <Link href={`/candidates/${x.candidateId}`} className="hover:text-primary">{x.candidate}</Link> : <Link href={`/vacancies/${x.vacancyId}`} className="hover:text-primary">{x.title}</Link>}</p>
        <p className="text-[13px] leading-5 text-gray-500">{about === "vacancy" ? x.client : `${x.title}, ${x.client}`} · {interviewKind[x.kind].toLowerCase()}, {plural(x.minutes, "minute")} · {x.consultant}</p>
        {x.status === "Planned" && x.place && <p className="truncate text-[13px] text-gray-500">{link ? <a href={link} target="_blank" rel="noreferrer noopener" className="font-medium text-primary hover:underline">Open the meeting</a> : x.place}</p>}
        {x.feedback && <p className="mt-1 text-[13px] leading-5 text-gray-600">{x.feedback}</p>}
      </div>
      {x.rating ? <Stars value={x.rating} /> : <Badge tone={x.status === "Cancelled" ? "neutral" : started ? "warning" : "info"}>{x.status === "Planned" && started ? "Result missing" : x.status}</Badge>}
      {x.canEdit && (
        <div className="flex w-full flex-wrap gap-1.5 pl-[52px] max-lg:pl-0">
          {started && <FormDialog trigger={{ label: "Add the result", look: "small", icon: <Star size={14} aria-hidden="true" />, name: `Add the result of the interview with ${x.candidate}` }} icon={<Star size={20} />} title={`How was the interview with ${x.candidate}?`} submit="Save result" success="The result is saved." action={finishInterview.bind(null, x.id)}><RatingField /><AreaField label="Feedback" name="feedback" maxLength={1000} placeholder="What went well, and what did the client say?" /></FormDialog>}
          <FormDialog trigger={{ label: "Change", look: "small", icon: <CalendarClock size={14} aria-hidden="true" />, name: `Change the interview with ${x.candidate}` }} icon={<CalendarClock size={20} />} title="Change the interview" text={`${x.candidate}, ${x.title}`} submit="Save" success="The interview is changed." action={moveInterview.bind(null, x.id)}><Slot x={x} /></FormDialog>
          <FormDialog trigger={{ label: "Cancel", look: "small", danger: true, icon: <CalendarX size={14} aria-hidden="true" />, name: `Cancel the interview with ${x.candidate}` }} tone="danger" icon={<CalendarX size={20} />} title="Cancel this interview?" text={`${x.candidate} stays in the process. Tell them and the client yourself: the app does not send messages.`} submit="Cancel interview" success="The interview is cancelled." action={cancelInterview.bind(null, x.id)} />
        </div>
      )}
    </div>
  );
}
