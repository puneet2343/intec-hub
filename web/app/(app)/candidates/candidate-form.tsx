import { Pencil, UserPlus } from "lucide-react";
import { AreaField, FormDialog, SelectField, SkillField, TextField } from "@/components/form";
import { choices } from "@/lib/filters";
import type { CandidateDetail, Options } from "@/lib/types";
import { saveCandidate } from "@/lib/work";

/** Adds a new person, or changes one. */
export function CandidateForm({ options, candidate: c, phone }: { options: Options; candidate?: CandidateDetail; phone?: boolean }) {
  const title = c ? "Change candidate" : "New candidate";
  const Icon = c ? Pencil : UserPlus;
  return (
    <FormDialog trigger={{ label: c ? "Change" : "New candidate", look: phone ? (c ? "bar" : "barPrimary") : c ? "head" : "primary", icon: <Icon size={phone ? 18 : 15} aria-hidden="true" /> }} width={680} icon={<Icon size={20} />} title={title}
      text={c ? c.name : "The email address must be new. This stops the same person from being saved twice."} submit={c ? "Save changes" : "Save candidate"} success={c ? "The changes are saved." : "The candidate is saved."} action={saveCandidate.bind(null, c?.id ?? 0)}>
      <TextField data-first="" label="First name" name="firstName" required maxLength={40} defaultValue={c?.firstName} />
      <TextField label="Last name" name="lastName" required maxLength={40} defaultValue={c?.lastName} />
      <TextField label="Email" name="email" type="email" required maxLength={160} defaultValue={c?.email} />
      <TextField label="Phone" name="phone" type="tel" maxLength={30} defaultValue={c?.phone ?? ""} />
      <TextField label="Job title" name="jobTitle" required minLength={2} maxLength={80} defaultValue={c?.jobTitle} />
      <SelectField label="Area" name="area" required choose="Choose" defaultValue={c?.area} options={choices(options.areas)} />
      <TextField label="Location" name="location" required minLength={2} maxLength={60} defaultValue={c?.location} />
      <TextField label="Can start from" name="availableFrom" type="date" defaultValue={c?.availableFrom ?? ""} />
      <SkillField skills={options.skills} chosen={c?.skills.map((x) => x.id)} hint="used for matching" />
      <AreaField label="Summary" name="summary" rows={3} maxLength={1000} defaultValue={c?.summary ?? ""} />
    </FormDialog>
  );
}
