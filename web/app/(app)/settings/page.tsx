import type { Metadata } from "next";
import { DatabaseBackup, KeyRound, UserRound } from "lucide-react";
import { FormDialog, TextField } from "@/components/form";
import { Avatar, Badge, Button, Field, Panel, Screen } from "@/components/ui";
import { getMe } from "@/lib/api";
import { DEMO } from "@/lib/demo";
import { startAgain } from "@/lib/demo-actions";
import type { Role } from "@/lib/types";
import { changePassword } from "@/lib/work";

export const metadata: Metadata = { title: "Settings" };

const rights: Record<Role, string[]> = {
  Director: ["See and change everything", "Add people, change roles and reset passwords", "Read the activity log", "Send invoices and mark them as paid"],
  Operations: ["See and change all vacancies, candidates and clients", "Send invoices and mark them as paid", "Import candidates and join double records", "Erase personal data on request"],
  Consultant: ["See everything, and change your own vacancies and clients", "Plan interviews and move your candidates", "Make a progress link for your clients", "See the invoices of your placements"],
  Resourcer: ["See all vacancies, candidates and clients", "Add candidates and put them forward", "Import lists and join double records"],
};

export default async function Page() {
  const me = await getMe();
  return (
    <Screen title="Settings" text="Your account and what you may do.">
      <div className="mt-5 grid items-start gap-3 max-lg:mt-0 lg:grid-cols-2 lg:gap-4">
        <Panel title="Your account" icon={<UserRound size={16} />}>
          <div className="flex items-center gap-4"><Avatar name={me.name} big /><div><p className="text-[17px] font-semibold text-secondary">{me.name}</p><p className="text-[14px] text-gray-500">{me.jobTitle}</p></div><span className="ml-auto"><Badge tone="info">{me.role}</Badge></span></div>
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-gray-100 pt-4"><Field label="User name">{me.userName}</Field><Field label="Signed in for">At most 8 hours</Field></div>
        </Panel>
        <Panel title="Password" icon={<KeyRound size={16} />}>
          <p className="mb-4 text-[14px] leading-5 text-gray-500">A new password signs you out on every other device at once.</p>
          <FormDialog trigger={{ label: "Change password", look: "primary", icon: <KeyRound size={15} aria-hidden="true" /> }} icon={<KeyRound size={20} />} title="Change password" text="At least 10 characters. A short sentence works well." submit="Change password" success="Your password is changed." action={changePassword}>
            <TextField data-first="" label="Current password" name="current" type="password" autoComplete="current-password" required wide maxLength={200} /><TextField label="New password" name="next" type="password" autoComplete="new-password" required minLength={10} maxLength={200} /><TextField label="New password again" name="again" type="password" autoComplete="new-password" required minLength={10} maxLength={200} />
          </FormDialog>
        </Panel>
        {DEMO && (
          <Panel className="lg:col-span-2" title="Demo data" icon={<DatabaseBackup size={16} />}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 text-[14px] leading-5 text-gray-600">Demo: your changes stay in this browser. Nobody else sees them, and other people cannot change what you see.</p>
              <form action={startAgain}><Button type="submit">Start again with fresh demo data</Button></form>
            </div>
          </Panel>
        )}
        <Panel className="lg:col-span-2" title="What you may do" icon={<KeyRound size={16} />}><ul className="grid gap-2 text-[14px] text-gray-700 sm:grid-cols-2">{rights[me.role].map((x) => <li key={x} className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />{x}</li>)}</ul></Panel>
      </div>
    </Screen>
  );
}
