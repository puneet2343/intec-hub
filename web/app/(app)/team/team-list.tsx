"use client";

import { useState, useTransition } from "react";
import { KeyRound, Pencil, Power, PowerOff, Search, ShieldCheck, UserPlus } from "lucide-react";
import { FormDialog, SelectField, TextField } from "@/components/form";
import { Dialog, DialogActions, DialogHeader } from "@/components/dialog";
import { Button, Empty, Notice } from "@/components/ui";
import { setActive } from "@/lib/actions";
import { cx } from "@/lib/cx";
import { initials, plural, shortMoney } from "@/lib/format";
import type { Role, TeamMember } from "@/lib/types";
import { resetPassword, saveUser } from "@/lib/work";

const roles: Role[] = ["Director", "Operations", "Consultant", "Resourcer"];
const rights: Record<Role, string[]> = {
  Director: ["Full access"], Operations: ["All vacancies", "Import"], Consultant: ["Own vacancies", "New vacancies"], Resourcer: ["Put forward", "Import"],
};

/** Adds an account, or changes one. */
export function UserForm({ user: x, phone }: { user?: TeamMember; phone?: boolean }) {
  return (
    <FormDialog trigger={x ? { label: `Change ${x.name}`, look: "row", icon: <Pencil size={14} aria-hidden="true" /> } : { label: "New account", look: phone ? "barPrimary" : "primary", icon: <UserPlus size={phone ? 18 : 15} aria-hidden="true" /> }} icon={x ? <Pencil size={20} /> : <UserPlus size={20} />} title={x ? "Change account" : "New account"}
      text={x ? `@${x.userName}` : "Tell the person the password yourself. They can change it in their settings."} submit={x ? "Save changes" : "Create account"} success={x ? "The changes are saved." : "The account is ready."} action={saveUser.bind(null, x?.id ?? 0)}>
      <TextField data-first="" label="First name" name="firstName" required maxLength={40} defaultValue={x?.firstName} /><TextField label="Last name" name="lastName" required maxLength={40} defaultValue={x?.lastName} />
      <TextField label="Job title" name="jobTitle" wide required minLength={2} maxLength={80} defaultValue={x?.jobTitle} />
      <SelectField label="Role" name="role" defaultValue={x?.role ?? "Consultant"} options={roles.map((r) => ({ value: r, label: r }))} /><TextField label="Target a month" hint="£, consultants only" name="monthlyTarget" inputMode="decimal" defaultValue={x?.monthlyTarget ?? 20000} />
      {!x && <><TextField label="User name" name="userName" required minLength={2} maxLength={40} autoComplete="off" /><TextField label="First password" hint="10 or more" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} /></>}
    </FormDialog>
  );
}

export function TeamList({ team, me }: { team: TeamMember[]; me: number }) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [asked, setAsked] = useState<TeamMember | null>(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const text = q.trim().toLowerCase();
  const rows = team.filter((x) => (!role || x.role === role) && `${x.name} ${x.userName} ${x.jobTitle}`.toLowerCase().includes(text));

  const change = (x: TeamMember) => start(async () => {
    let error: string | undefined;
    try { error = (await setActive(x.id, !x.isActive))?.error; } catch { error = "The change could not be saved. Please try again."; }
    setOpen(false);
    setMessage(error ? { tone: "danger", text: error } : { tone: "success", text: x.isActive ? `${x.name} is switched off and signed out.` : `${x.name} can sign in again.` });
  });

  return (
    <>
      <div className="mt-5 flex items-center gap-2 rounded-2xl border border-gray-200 bg-white p-3.5 shadow-sm max-lg:mt-0 max-lg:p-3">
        <label className="relative min-w-0 flex-1"><span className="sr-only">Search people</span><Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input type="search" maxLength={80} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, user name or job" className="form-input adm-input !pl-10" /></label>
        <label className="w-[190px] max-lg:w-[128px]"><span className="sr-only">Role</span><select value={role} onChange={(e) => setRole(e.target.value)} className="form-select adm-input"><option value="">All roles</option>{roles.map((x) => <option key={x}>{x}</option>)}</select></label>
      </div>
      {message && <Notice tone={message.tone} className="mt-3">{message.text}</Notice>}
      <section className="mt-4 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm max-lg:mt-3">
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 sm:px-5"><h2 className="flex items-center gap-2 text-[15px] font-semibold text-secondary"><ShieldCheck size={16} className="text-primary" aria-hidden="true" />Accounts</h2><p className="text-[13px] text-gray-500">{plural(team.filter((x) => x.isActive).length, "active account")}</p></div>
        {rows.length === 0 ? <Empty title="Nobody found" action={<Button onClick={() => { setQ(""); setRole(""); }}>Clear filters</Button>}>Try another name or role.</Empty> : (
          <ul className="divide-y divide-gray-100">
            {rows.map((x) => (
              <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
                <div className="flex min-w-0 items-center gap-3">
                  <span aria-hidden="true" className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sm font-bold", x.isActive ? "bg-primary text-white" : "bg-gray-100 text-gray-500")}>{initials(x.name)}</span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-[15px] font-semibold text-secondary">{x.name}</span>
                      {x.id === me && <span className="rounded-md bg-primary/10 px-1.5 text-[12px] font-bold text-primary">You</span>}
                      <span className="rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-gray-700">{x.role}</span>
                      {!x.isActive && <span className="rounded-md bg-red-50 px-1.5 text-[12px] font-bold text-red-600">Switched off</span>}
                    </div>
                    <p className="mt-0.5 truncate text-[13px] text-gray-500">@{x.userName} · {x.jobTitle}{x.monthlyTarget > 0 && ` · target ${shortMoney(x.monthlyTarget)} a month`}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 max-lg:hidden">{rights[x.role].map((r) => <span key={r} className="rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[12px] font-semibold text-gray-600">{r}</span>)}</div>
                <div className="flex items-center justify-end gap-1.5"><UserForm user={x} />
                {x.id !== me && <FormDialog trigger={{ label: `New password for ${x.name}`, look: "row", icon: <KeyRound size={14} aria-hidden="true" /> }} icon={<KeyRound size={20} />} title={`New password for ${x.name}`} text="All sessions of this person end at once." submit="Set password" success={`${x.name} has a new password.`} action={resetPassword.bind(null, x.id)}><TextField data-first="" label="New password" hint="10 or more" name="password" type="password" autoComplete="new-password" wide required minLength={10} maxLength={200} /></FormDialog>}
                {x.id !== me && (
                  <button type="button" disabled={pending} aria-label={`Switch ${x.name} ${x.isActive ? "off" : "on"}`} onClick={() => { setAsked(x); setOpen(true); }}
                    className={cx("inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-[13px] font-semibold transition disabled:opacity-50 max-lg:h-11 max-lg:w-11 max-lg:rounded-full max-lg:px-0", x.isActive ? "text-gray-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600" : "text-primary hover:border-primary/40")}>
                    {x.isActive ? <PowerOff size={14} aria-hidden="true" /> : <Power size={14} aria-hidden="true" />}<span className="max-lg:hidden">Switch {x.isActive ? "off" : "on"}</span>
                  </button>
                )}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Dialog open={open} onClose={() => setOpen(false)} dismissible={!pending} label="Change access">
        {asked && (
          <>
            <DialogHeader icon={asked.isActive ? <PowerOff size={20} /> : <Power size={20} />} tone={asked.isActive ? "danger" : "info"} title={`Switch ${asked.name} ${asked.isActive ? "off" : "on"}?`}>
              {asked.isActive ? `${asked.name} is signed out at once and cannot sign in. Vacancies and numbers stay. You can switch the account on again.` : `${asked.name} can sign in again with the same password and rights.`}
            </DialogHeader>
            <DialogActions><Button disabled={pending} onClick={() => setOpen(false)}>Cancel</Button><Button busy={pending} variant={asked.isActive ? "danger" : "primary"} onClick={() => change(asked)}>Switch {asked.isActive ? "off" : "on"}</Button></DialogActions>
          </>
        )}
      </Dialog>
    </>
  );
}
