"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { ArrowLeft, BriefcaseBusiness, FileText, MapPin, Plus, PoundSterling, Save } from "lucide-react";
import { AreaField, SelectField, SkillField, TextField } from "@/components/form";
import { Notice, Panel, Spinner } from "@/components/ui";
import { saveVacancy } from "@/lib/actions";
import { cx } from "@/lib/cx";
import { choices, jobTypes } from "@/lib/filters";
import type { Option, Options, Vacancy } from "@/lib/types";

const grid = "grid gap-4 sm:grid-cols-2";
const list = (x: Option[]) => x.map((o) => ({ value: o.id, label: o.name }));

/** For a new vacancy, and for changing an open one. */
export function VacancyForm({ options, chooseConsultant, vacancy: v }: { options: Options; chooseConsultant: boolean; vacancy?: Vacancy }) {
  const [state, action, pending] = useActionState(saveVacancy, null);
  const [type, setType] = useState<string>(v?.type ?? "Permanent");
  const contract = type === "Contract";
  const per = contract ? "£ a day" : "£ a year";
  const label = pending ? "Saving" : v ? "Save changes" : "Create vacancy";
  return (
    // Sent by hand, because React empties a form after its action and a refused form must keep what was typed.
    <form onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }} className="mt-4 max-lg:mt-0">
      {v && <><input type="hidden" name="id" value={v.id} /><input type="hidden" name="version" value={v.version} /></>}
      <div className="z-30 mb-4 flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white/95 p-2 shadow-sm backdrop-blur-xl max-lg:hidden lg:sticky lg:top-2">
        <Link href={v ? `/vacancies/${v.id}` : "/vacancies"} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 text-[13px] font-semibold text-secondary hover:bg-gray-50"><ArrowLeft size={15} aria-hidden="true" />Back</Link>
        <button disabled={pending} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(40,63,143,0.18)] hover:bg-primary-dark disabled:opacity-50">{pending ? <Spinner /> : v ? <Save size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}{label}</button>
      </div>
      {state?.error && <Notice className="mb-4">{state.error}</Notice>}
      <div className="grid items-start gap-3 lg:gap-4 xl:grid-cols-2">
        <div className="space-y-3 lg:space-y-4">
          <Panel title="The job" icon={<BriefcaseBusiness size={16} />}>
            <div className={grid}>
              <TextField label="Job title" wide name="title" required minLength={3} maxLength={120} defaultValue={v?.title} placeholder="For example Senior Data Engineer" />
              <SelectField label="Client" name="clientId" required choose="Choose" defaultValue={v?.clientId} options={list(options.clients)} />
              <SelectField label="Area" name="area" required choose="Choose" defaultValue={v?.area} options={choices(options.areas)} />
              {chooseConsultant && <SelectField label="Consultant" wide name="consultantId" required choose="Choose" defaultValue={v?.consultantId} options={list(options.consultants)} />}
            </div>
          </Panel>
          <Panel title="Text and skills" text="The skills find matching candidates for you" icon={<FileText size={16} />}>
            <div className={grid}>
              <SkillField skills={options.skills} chosen={v?.skills.map((x) => x.id)} hint="three to five work best" />
              <AreaField label="Description" name="description" maxLength={4000} rows={6} defaultValue={v?.description ?? ""} placeholder="The team, the work and what matters to the client" />
            </div>
          </Panel>
        </div>
        <div className="space-y-3 lg:space-y-4">
          <Panel title="Where" icon={<MapPin size={16} />}>
            <div className={grid}>
              <TextField label="Location" name="location" required minLength={2} maxLength={60} defaultValue={v?.location} placeholder="For example London" />
              <SelectField label="Workplace" name="workplace" required defaultValue={v?.workplace ?? "OnSite"} options={[{ value: "OnSite", label: "On site" }, { value: "Hybrid", label: "Hybrid" }, { value: "Remote", label: "Remote" }]} />
            </div>
          </Panel>
          <Panel title="Type and pay" icon={<PoundSterling size={16} />}>
            <fieldset><legend className="mb-1.5 text-[13px] font-semibold text-secondary">Job type</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {jobTypes.map((x) => (
                  <label key={x} className={cx("flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 text-[14px] font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30", type === x ? "border-primary/50 bg-primary/[0.05] text-primary" : "border-gray-200 bg-white text-gray-600 hover:border-primary/30")}>
                    <input type="radio" name="type" value={x} checked={type === x} onChange={() => setType(x)} className="h-4 w-4 accent-primary" />{x}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <TextField label="Pay from" hint={per} name="payFrom" inputMode="decimal" required defaultValue={v?.payFrom} placeholder={contract ? "450" : "55,000"} />
              <TextField label="Pay to" hint={per} name="payTo" inputMode="decimal" required defaultValue={v?.payTo} placeholder={contract ? "550" : "65,000"} />
              {contract && <TextField label="Length" hint="months" name="months" type="number" min={1} max={36} required defaultValue={v?.months ?? undefined} />}
              {contract && <label className="flex min-h-11 items-center gap-2.5 self-end text-[14px] font-medium text-gray-700"><input type="checkbox" name="outsideIr35" defaultChecked={v?.outsideIr35 ?? false} className="h-5 w-5 accent-primary" />Outside IR35</label>}
            </div>
          </Panel>
        </div>
      </div>
      <div className="mt-4 lg:hidden"><button disabled={pending} data-variant="primary" data-size="lg" className="adm-btn w-full">{pending && <Spinner />}{label}</button></div>
    </form>
  );
}
