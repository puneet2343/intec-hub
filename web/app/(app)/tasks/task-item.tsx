"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { Check, Trash2 } from "lucide-react";
import { ActionButton } from "@/components/form";
import { toast } from "@/components/toast";
import { cx } from "@/lib/cx";
import { shortWeekday } from "@/lib/format";
import { linkTo } from "@/lib/nav";
import type { Task } from "@/lib/types";
import { deleteTask, setTaskDone } from "@/lib/work";

export function TaskItem({ x, today, showWho }: { x: Task; today: string; showWho: boolean }) {
  const [done, setDone] = useOptimistic(x.doneOn !== null);
  const [pending, start] = useTransition();
  const flip = () => start(async () => {
    setDone(!done);
    try { const result = await setTaskDone(x.id, !done); if (result && "error" in result) toast(result.error, "danger"); else toast(done ? "The task is open again." : "Done. Well done."); } catch { toast("The change could not be saved. Please try again.", "danger"); }
  });
  const late = !done && x.dueOn < today;
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <button type="button" role="checkbox" aria-checked={done} aria-label={`Done: ${x.title}`} disabled={!x.canEdit || pending} onClick={flip} className="-m-2 grid h-10 w-10 shrink-0 place-items-center disabled:opacity-60"><span className={cx("grid h-6 w-6 place-items-center rounded-full border-2 transition-colors", done ? "border-emerald-600 bg-emerald-600 text-white" : "border-gray-300 bg-white text-transparent hover:border-primary")}><Check size={14} strokeWidth={3} aria-hidden="true" /></span></button>
      <div className="min-w-0 flex-1">
        <p className={cx("text-[14px] font-semibold leading-5", done ? "text-gray-500 line-through" : "text-secondary")}>{x.title}</p>
        <p className="truncate text-[13px] text-gray-500">{x.on && x.onId && <><Link href={linkTo(x.on, x.onId)} className="font-medium text-primary hover:underline">{x.onName}</Link> · </>}{showWho ? x.assignee : x.createdBy === x.assignee ? "own task" : `from ${x.createdBy}`}</p>
      </div>
      <span className={cx("shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold", late ? "bg-red-50 text-red-700" : x.dueOn === today && !done ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-600")}>{x.dueOn === today ? "Today" : shortWeekday(x.dueOn)}</span>
      {x.canEdit && <ActionButton label="Delete task" name={`Delete the task ${x.title}`} look="row" danger icon={<Trash2 size={14} aria-hidden="true" />} success="The task is deleted." action={() => deleteTask(x.id)} />}
    </li>
  );
}
