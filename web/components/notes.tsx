import { CalendarCheck, CircleCheckBig, Mail, MessageSquareText, Phone, Trash2, Users } from "lucide-react";
import { get } from "@/lib/api";
import { addDays, dateTime, today } from "@/lib/format";
import type { Note, NoteKind, Option, Subject } from "@/lib/types";
import { addNote, addTask, deleteNote } from "@/lib/work";
import { ActionButton, AreaField, FormDialog, SelectField, TextField } from "./form";
import { Empty, Panel } from "./ui";

const icons: Record<NoteKind, typeof Mail> = { Note: MessageSquareText, Call: Phone, Email: Mail, Meeting: Users };
const texts: Record<NoteKind, string> = { Note: "wrote a note", Call: "had a call", Email: "sent an email", Meeting: "had a meeting" };

/** Calls, emails, meetings and notes about one record, newest first. */
export async function Notes({ on, id }: { on: Subject; id: number }) {
  const notes = await get<Note[]>(`/notes?on=${on}&id=${id}`);
  return (
    <Panel title="Notes and calls" icon={<MessageSquareText size={16} />} bodyClassName=""
      action={
        <FormDialog trigger={{ label: "Add a note", look: "small", icon: <MessageSquareText size={14} aria-hidden="true" /> }} icon={<MessageSquareText size={20} />} title="Add a note" text="Everybody in the team can read it." submit="Save" success="The note is saved." action={addNote.bind(null, on, id)}>
          <SelectField label="What happened" name="kind" wide defaultValue="Call" options={[{ value: "Call", label: "Call" }, { value: "Email", label: "Email" }, { value: "Meeting", label: "Meeting" }, { value: "Note", label: "Just a note" }]} />
          <AreaField label="Text" name="text" required minLength={2} maxLength={2000} rows={5} data-first="" />
        </FormDialog>
      }>
      {notes.length === 0 ? <Empty icon={<MessageSquareText size={20} />} title="No notes yet">Write down the first call, so the next colleague knows what was said.</Empty> : (
        <ul className="divide-y divide-gray-100">
          {notes.map((x) => { const Icon = icons[x.kind]; return (
            <li key={x.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/[0.07] text-primary"><Icon size={16} aria-hidden="true" /></span>
              <div className="min-w-0 flex-1"><p className="text-[13px] text-gray-500"><b className="font-semibold text-secondary">{x.author}</b> {texts[x.kind]} · {dateTime(x.atUtc)}</p><p className="mt-0.5 whitespace-pre-line break-words text-[14px] leading-5 text-gray-700">{x.text}</p></div>
              {x.mine && <ActionButton label="Delete note" look="row" danger icon={<Trash2 size={14} aria-hidden="true" />} success="The note is deleted." action={deleteNote.bind(null, x.id)} />}
            </li>
          ); })}
        </ul>
      )}
    </Panel>
  );
}

/** A task about this record, or a free one when there is no record. */
export function AddTask({ on, id, name, team, me, look = "head" }: { on?: Subject; id?: number; name?: string; team: Option[]; me: number; look?: "head" | "primary" | "barPrimary" | "small" }) {
  const now = today();
  return (
    <FormDialog trigger={{ label: on ? "Add a task" : "New task", look, icon: <CircleCheckBig size={look === "barPrimary" ? 18 : 15} aria-hidden="true" /> }} icon={<CalendarCheck size={20} />} title="New task" text={name ? `About ${name}` : "For you or for a colleague."} submit="Save task" success="The task is saved." action={addTask.bind(null, on ?? null, id ?? null)}>
      <TextField data-first="" label="What must be done" name="title" wide required minLength={3} maxLength={160} placeholder="For example call the hiring manager" />
      <TextField label="Until" name="dueOn" type="date" required min={now} defaultValue={addDays(now, 1)} />
      <SelectField label="Who" name="assigneeId" defaultValue={me} options={team.map((x) => ({ value: x.id, label: x.name }))} />
    </FormDialog>
  );
}
