"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { cx } from "@/lib/cx";
import type { SkillOption } from "@/lib/types";
import type { Done } from "@/lib/work";
import { Dialog, DialogActions, DialogHeader } from "./dialog";
import { toast } from "./toast";
import { Button, headButton, Notice, rowButton } from "./ui";

const failed = "The change could not be saved. Please try again.";
type Look = "primary" | "head" | "bar" | "barPrimary" | "row" | "link" | "small";
const looks: Record<Look, string> = {
  primary: headButton(true), head: headButton(), bar: "adm-icon-btn", barPrimary: "adm-icon-btn", row: rowButton,
  link: "inline-flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline max-lg:min-h-11",
  small: "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 text-[13px] font-semibold text-secondary transition hover:border-primary/40 hover:text-primary disabled:opacity-50 max-lg:h-11 max-lg:rounded-full",
};
const iconOnly = (look: Look) => look === "bar" || look === "barPrimary" || look === "row";
type Trigger = { label: string; icon?: ReactNode; look?: Look; danger?: boolean; className?: string; /** Read aloud instead of the label. */ name?: string };

function TriggerButton({ label, icon, look = "head", danger, className, name, ...rest }: Trigger & { onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-haspopup="dialog" aria-label={name ?? (iconOnly(look) ? label : undefined)} title={iconOnly(look) ? label : undefined} data-variant={look === "barPrimary" ? "primary" : undefined}
      className={cx(looks[look], danger && "hover:!border-red-200 hover:!bg-red-50 hover:!text-red-600", className)} {...rest}>{icon}{!iconOnly(look) && label}</button>
  );
}

/** A button that opens a form in a dialog. The dialog stays open, with everything that was typed, until the change is really saved. */
export function FormDialog({ trigger, title, text, icon, submit, action, success, width = 520, tone, children }: {
  trigger: Trigger; title: string; text?: ReactNode; icon?: ReactNode; submit: string; action: (form: FormData) => Promise<Done>; success: string; width?: number; tone?: "danger"; children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const send = (form: FormData) => start(async () => {
    setError("");
    let result: Done;
    try { result = await action(form); } catch { result = { error: failed }; }
    if (result && "error" in result) { setError(result.error); return; }
    setOpen(false);
    toast(success);
    if (result?.go) router.push(result.go);
  });
  return (
    <>
      <TriggerButton {...trigger} onClick={() => { setError(""); setOpen(true); }} />
      <Dialog open={open} onClose={() => setOpen(false)} dismissible={!pending} label={title} width={children ? width : 430}>
        <form onSubmit={(e) => { e.preventDefault(); send(new FormData(e.currentTarget)); }}>
          <DialogHeader icon={icon} tone={tone ?? "info"} title={title}>{text}</DialogHeader>
          {children && <div className="mt-4 grid gap-x-4 gap-y-3.5 sm:grid-cols-2">{children}</div>}
          {error && <Notice className="mt-4">{error}</Notice>}
          <DialogActions><Button disabled={pending} onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" busy={pending} variant={tone === "danger" ? "danger" : "primary"}>{submit}</Button></DialogActions>
        </form>
      </Dialog>
    </>
  );
}

/** A button that does its work at once. */
export function ActionButton({ action, success, ...trigger }: Trigger & { action: () => Promise<Done>; success: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <TriggerButton {...trigger} disabled={pending} onClick={() => start(async () => {
      let result: Done;
      try { result = await action(); } catch { result = { error: failed }; }
      if (result && "error" in result) toast(result.error, "danger");
      else { toast(success); if (result?.go) router.push(result.go); }
    })} />
  );
}

/* ---------- fields ---------- */

type Common = { label: string; hint?: string; wide?: boolean };
function Labelled({ label, hint, wide, required, children }: Common & { required?: boolean; children: ReactNode }) {
  return (
    <label className={cx("block min-w-0", wide && "sm:col-span-2")}>
      <span className="mb-1.5 flex items-center justify-between gap-2 text-[13px] font-semibold text-secondary"><span>{label}{required && <span className="ml-0.5 text-red-600" aria-hidden="true">*</span>}</span>{hint && <span className="font-normal text-gray-500">{hint}</span>}</span>{children}
    </label>
  );
}
export const TextField = ({ label, hint, wide, ...rest }: Common & ComponentPropsWithoutRef<"input">) => <Labelled {...{ label, hint, wide }} required={rest.required}><input {...rest} className="form-input adm-input" /></Labelled>;
export const AreaField = ({ label, hint, wide = true, rows = 4, ...rest }: Common & ComponentPropsWithoutRef<"textarea">) => <Labelled {...{ label, hint, wide }} required={rest.required}><textarea {...rest} rows={rows} className="form-textarea adm-input !h-auto resize-y !py-2.5" /></Labelled>;
export function SelectField({ label, hint, wide, options, choose, ...rest }: Common & { options: { value: string | number; label: string }[]; /** The empty first line. */ choose?: string } & ComponentPropsWithoutRef<"select">) {
  return (
    <Labelled {...{ label, hint, wide }} required={rest.required}>
      <select {...rest} defaultValue={rest.defaultValue ?? (choose !== undefined ? "" : undefined)} className="form-select adm-input">{choose !== undefined && <option value="" disabled={rest.required}>{choose}</option>}{options.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select>
    </Labelled>
  );
}

/** Chosen skills as labels, and a search in the shared list. */
export function SkillField({ skills, chosen = [], hint }: { skills: SkillOption[]; chosen?: number[]; hint?: string }) {
  const [ids, setIds] = useState(chosen);
  const [q, setQ] = useState("");
  const text = q.trim().toLowerCase();
  const found = skills.filter((x) => !ids.includes(x.id) && (!text || `${x.name} ${x.area}`.toLowerCase().includes(text))).slice(0, 10);
  return (
    <div className="min-w-0 sm:col-span-2" role="group" aria-label="Skills">
      <p className="mb-1.5 flex items-center justify-between gap-2 text-[13px] font-semibold text-secondary">Skills{hint && <span className="font-normal text-gray-500">{hint}</span>}</p>
      {ids.map((x) => <input key={x} type="hidden" name="skillIds" value={x} />)}
      {ids.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {ids.map((x) => { const name = skills.find((s) => s.id === x)?.name ?? ""; return (
            <li key={x}><button type="button" aria-label={`Remove ${name}`} onClick={() => setIds((l) => l.filter((i) => i !== x))} className="inline-flex h-8 max-lg:h-10 items-center gap-1 rounded-full bg-primary pl-3 pr-2 text-[13px] font-semibold text-white hover:bg-primary-dark">{name}<X size={14} aria-hidden="true" /></button></li>
          ); })}
        </ul>
      )}
      <div className="relative">
        <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
        <input type="search" value={q} aria-label="Search skills" placeholder="Search skills or an area" onChange={(e) => setQ(e.target.value)} className="form-input adm-input !pl-10"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (text && found[0]) { setIds((l) => [...l, found[0].id]); setQ(""); } } }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {found.map((x) => <button key={x.id} type="button" onClick={() => { setIds((l) => [...l, x.id]); setQ(""); }} className="h-8 max-lg:h-10 rounded-full border border-gray-200 bg-white px-3 text-[13px] font-medium text-gray-600 hover:border-primary/40 hover:text-primary">{x.name}</button>)}
        {found.length === 0 && <p className="text-[13px] text-gray-500">No other skill has this name.</p>}
      </div>
    </div>
  );
}
