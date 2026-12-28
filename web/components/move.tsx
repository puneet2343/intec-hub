"use client";

import { useState, useTransition } from "react";
import { ArrowRight, CircleCheck, UserX } from "lucide-react";
import { moveCandidate } from "@/lib/actions";
import { cx } from "@/lib/cx";
import { addDays, money, today } from "@/lib/format";
import type { JobType, Stage } from "@/lib/types";
import { FormDialog, TextField } from "./form";
import { toast } from "./toast";
import { Spinner } from "./ui";

/** One candidate on one vacancy, with everything the buttons need. */
export type Moving = { id: number; name: string; stage: Stage; version: string; type: JobType; payFrom: number; payTo: number; expectedFee: number };
const labels: Partial<Record<Stage, string>> = { Submitted: "Move to interview", Interview: "Move to offer" };
export const nextStage: Partial<Record<Stage, Stage>> = { Submitted: "Interview", Interview: "Offer", Offer: "Placed" };

export async function moveTo(x: Pick<Moving, "id" | "name" | "version">, stage: Stage) {
  const form = new FormData();
  form.set("stage", stage);
  let error: string | undefined;
  try { error = (await moveCandidate(x.id, x.version, null, form))?.error; } catch { error = "The change could not be saved. Please try again."; }
  if (error) toast(error, "danger"); else toast(`${x.name} moved to ${stage.toLowerCase()}.`);
}

/** One step forward is one click. Placing and rejecting cannot be undone, so they ask first. */
export function MoveButtons({ x, compact }: { x: Moving; compact?: boolean }) {
  const [pending, start] = useTransition();
  const label = labels[x.stage];
  return (
    <div className="flex items-center gap-1.5 max-lg:w-full">
      {label ? (
        <button type="button" disabled={pending} aria-label={`${label}: ${x.name}`} onClick={() => start(() => moveTo(x, nextStage[x.stage]!))}
          className={cx("inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-semibold text-white hover:bg-primary-dark disabled:opacity-50 max-lg:h-11 max-lg:flex-1 max-lg:rounded-full", compact && "flex-1")}>
          {pending ? <Spinner /> : <ArrowRight size={15} aria-hidden="true" />}{label}
        </button>
      ) : <Place x={x} compact={compact} />}
      <FormDialog trigger={{ label: "Reject", name: `Reject ${x.name}`, look: "row", icon: <UserX size={16} aria-hidden="true" />, danger: true, className: "!h-9 !w-9 !rounded-lg max-lg:!h-11 max-lg:!w-11 max-lg:!rounded-full" }}
        tone="danger" icon={<UserX size={20} />} title={`Reject ${x.name}?`} text={`${x.name} leaves this vacancy. It cannot be undone.`} submit="Reject" success={`${x.name} is rejected.`}
        action={(form) => { form.set("stage", "Rejected"); return moveCandidate(x.id, x.version, null, form); }} />
    </div>
  );
}

function Place({ x, compact }: { x: Moving; compact?: boolean }) {
  const day = x.type === "Contract";
  return (
    <FormDialog trigger={{ label: "Place", name: `Place: ${x.name}`, icon: <CircleCheck size={15} aria-hidden="true" />, className: cx("!h-9 !gap-1.5 !border-primary !bg-primary !px-3 !text-[13px] !text-white hover:!bg-primary-dark max-lg:!h-11 max-lg:flex-1 max-lg:!rounded-full", compact && "flex-1") }}
      icon={<CircleCheck size={20} />} title={`Place ${x.name}?`} text="This fills the vacancy, rejects everybody else still in it and prepares the invoices. It cannot be undone." submit="Place" success={`${x.name} is placed. The vacancy is filled.`}
      action={(form) => { form.set("stage", "Placed"); return moveCandidate(x.id, x.version, null, form); }}>
      <PlaceFields x={x} per={day ? "day" : "year"} />
    </FormDialog>
  );
}

function PlaceFields({ x, per }: { x: Moving; per: string }) {
  const [pay, setPay] = useState(String(x.payTo));
  const amount = Number(pay.replace(/[£,\s]/g, ""));
  const share = x.expectedFee / ((x.payFrom + x.payTo) / 2);
  const now = today();
  return (
    <>
      <TextField data-first="" label={`Agreed pay, £ a ${per}`} name="agreedPay" inputMode="decimal" required value={pay} onChange={(e) => setPay(e.target.value)} />
      <TextField label="First working day" name="startsOn" type="date" required min={now} max={addDays(now, 365)} defaultValue={addDays(now, 14)} />
      <p className="adm-well flex items-center justify-between px-4 py-3 text-[14px] text-gray-500 sm:col-span-2">Fee for this placement<b className="text-[16px] font-semibold text-secondary">{amount > 0 ? money(amount * share) : "Enter the pay"}</b></p>
    </>
  );
}
