import { Building2, Pencil, Plus } from "lucide-react";
import { FormDialog, SelectField, TextField } from "@/components/form";
import type { ClientDetail, Options } from "@/lib/types";
import { saveClient } from "@/lib/work";

export function ClientForm({ options, manager, client: c, phone }: { options: Options; manager: boolean; client?: ClientDetail; phone?: boolean }) {
  return (
    <FormDialog trigger={{ label: c ? "Change" : "New client", look: phone ? (c ? "bar" : "barPrimary") : c ? "head" : "primary", icon: c ? <Pencil size={phone ? 17 : 14} aria-hidden="true" /> : <Plus size={phone ? 20 : 16} aria-hidden="true" /> }} width={600} icon={<Building2 size={20} />}
      title={c ? "Change client" : "New client"} text={c?.name} submit={c ? "Save changes" : "Save client"} success={c ? "The changes are saved." : "The client is saved."} action={saveClient.bind(null, c?.id ?? 0)}>
      <TextField data-first="" label="Name" name="name" required minLength={2} maxLength={120} defaultValue={c?.name} />
      <TextField label="Industry" name="industry" required minLength={2} maxLength={60} defaultValue={c?.industry} />
      <TextField label="Location" name="location" maxLength={60} defaultValue={c?.location ?? ""} />
      <TextField label="Website" name="website" type="url" maxLength={160} defaultValue={c?.website ?? ""} placeholder="https://" />
      <TextField label="Pays within" hint="days" name="paymentDays" type="number" required min={1} max={120} defaultValue={c?.paymentDays ?? 30} />
      {manager && <SelectField label="Consultant" name="ownerId" required choose="Choose" defaultValue={c?.ownerId} options={options.consultants.map((x) => ({ value: x.id, label: x.name }))} />}
    </FormDialog>
  );
}
