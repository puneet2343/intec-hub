"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { ApiError, call, get, post, query } from "./api";
import { COOKIE } from "./session";
import type { SearchRow } from "./types";

// Changes that a form or a button sends. Every permission is checked by the C# API, these functions only pass on what the browser sent.

/** What a form gets back: a sentence about the mistake, or where to go next. */
export type Done = { error: string } | { go?: string } | null;
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const optional = (form: FormData, name: string) => text(form, name) || null;
const number = (form: FormData, name: string) => { const x = Number(text(form, name).replace(/[£,\s]/g, "")); return Number.isFinite(x) ? x : 0; };
const id = (value: number) => Math.trunc(Number(value));

async function change(work: () => Promise<Done | void>): Promise<Done> {
  let result: Done = null;
  try {
    result = (await work()) ?? null;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    result = { error: error.message };
  }
  refresh();
  return result;
}
const send = (path: string, body: unknown = {}, method = "POST") => change(async () => { await post(path, body, method); });

/* candidates */
const person = (form: FormData) => ({
  firstName: text(form, "firstName"), lastName: text(form, "lastName"), email: text(form, "email"), phone: optional(form, "phone"), jobTitle: text(form, "jobTitle"), area: text(form, "area"),
  location: text(form, "location"), availableFrom: optional(form, "availableFrom"), summary: optional(form, "summary"), skillIds: form.getAll("skillIds").map(Number),
});
export async function saveCandidate(candidate: number, form: FormData): Promise<Done> {
  return change(async () => {
    if (candidate) { await post(`/candidates/${id(candidate)}`, person(form), "PUT"); return; }
    return { go: `/candidates/${(await (await post("/candidates", person(form))).json()).id}` };
  });
}
export async function eraseCandidate(candidate: number): Promise<Done> { return send(`/candidates/${id(candidate)}/erase`); }
export async function uploadCv(candidate: number, form: FormData): Promise<Done> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file first." };
  const body = new FormData();
  body.set("file", file, file.name);
  return change(async () => { await call(`/candidates/${id(candidate)}/cv`, { method: "POST", body }); });
}
export async function deleteCv(candidate: number): Promise<Done> { return send(`/candidates/${id(candidate)}/cv`, {}, "DELETE"); }
export async function mergeCandidates(keep: number, remove: number): Promise<Done> { return send("/quality/merge", { keep: id(keep), remove: id(remove) }); }

/* clients */
export async function saveClient(client: number, form: FormData): Promise<Done> {
  const body = { name: text(form, "name"), industry: text(form, "industry"), location: optional(form, "location"), website: optional(form, "website"), paymentDays: Math.trunc(number(form, "paymentDays")), ownerId: number(form, "ownerId") || null };
  return change(async () => {
    if (client) { await post(`/clients/${id(client)}`, body, "PUT"); return; }
    return { go: `/clients/${(await (await post("/clients", body)).json()).id}` };
  });
}
export async function addContact(client: number, form: FormData): Promise<Done> {
  return send(`/clients/${id(client)}/contacts`, { name: text(form, "name"), jobTitle: text(form, "jobTitle"), email: text(form, "email"), phone: optional(form, "phone") });
}
export async function removeContact(contact: number): Promise<Done> { return send(`/contacts/${id(contact)}`, {}, "DELETE"); }
/** Gives back the whole address. It is shown once and cannot be read again. */
export async function makeLink(client: number, days: number): Promise<{ error: string } | { address: string }> {
  try {
    const { token } = await (await post(`/clients/${id(client)}/share`, { days: id(days) })).json();
    const head = await headers();
    refresh();
    return { address: `${head.get("x-forwarded-proto") ?? "http"}://${head.get("host")}/share/${token}` };
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    throw error;
  }
}
export async function stopLink(link: number): Promise<Done> { return send(`/share/${id(link)}`, {}, "DELETE"); }

/* vacancies and interviews */
export async function closeVacancy(vacancy: number, form: FormData): Promise<Done> { return send(`/vacancies/${id(vacancy)}/close`, { reason: text(form, "reason") }); }
export async function reopenVacancy(vacancy: number): Promise<Done> { return send(`/vacancies/${id(vacancy)}/reopen`); }
const slot = (form: FormData) => ({ day: text(form, "day"), time: `${text(form, "time")}:00`, minutes: Math.trunc(number(form, "minutes")), kind: text(form, "kind"), place: optional(form, "place") });
export async function planInterview(submission: number, form: FormData): Promise<Done> { return send(`/submissions/${id(submission)}/interviews`, slot(form)); }
export async function moveInterview(interview: number, form: FormData): Promise<Done> { return send(`/interviews/${id(interview)}`, slot(form), "PUT"); }
export async function finishInterview(interview: number, form: FormData): Promise<Done> { return send(`/interviews/${id(interview)}/done`, { rating: number(form, "rating"), feedback: optional(form, "feedback") }); }
export async function cancelInterview(interview: number): Promise<Done> { return send(`/interviews/${id(interview)}/cancel`); }

/* notes, tasks, search */
export async function addNote(on: string, about: number, form: FormData): Promise<Done> { return send("/notes", { on, id: id(about), kind: text(form, "kind"), text: text(form, "text") }); }
export async function deleteNote(note: number): Promise<Done> { return send(`/notes/${id(note)}`, {}, "DELETE"); }
export async function addTask(on: string | null, about: number | null, form: FormData): Promise<Done> {
  return send("/tasks", { title: text(form, "title"), dueOn: text(form, "dueOn"), assigneeId: number(form, "assigneeId") || null, on, onId: about });
}
export async function setTaskDone(task: number, done: boolean): Promise<Done> { return send(`/tasks/${id(task)}`, { done }, "PATCH"); }
export async function deleteTask(task: number): Promise<Done> { return send(`/tasks/${id(task)}`, {}, "DELETE"); }
export async function search(q: string): Promise<SearchRow[]> { return get<SearchRow[]>(`/search${query({ q: q.slice(0, 80) })}`); }

/* invoices */
export async function stepInvoice(invoice: number, step: "send" | "pay"): Promise<Done> { return send(`/invoices/${id(invoice)}/${step === "pay" ? "pay" : "send"}`); }

/* accounts */
export async function saveUser(user: number, form: FormData): Promise<Done> {
  const body = { firstName: text(form, "firstName"), lastName: text(form, "lastName"), jobTitle: text(form, "jobTitle"), role: text(form, "role"), monthlyTarget: number(form, "monthlyTarget") };
  return user ? send(`/team/${id(user)}`, body, "PUT") : send("/team", { ...body, userName: text(form, "userName"), password: String(form.get("password") ?? "") });
}
export async function resetPassword(user: number, form: FormData): Promise<Done> { return send(`/team/${id(user)}/password`, { password: String(form.get("password") ?? "") }); }
export async function changePassword(form: FormData): Promise<Done> {
  const next = String(form.get("next") ?? "");
  if (next !== String(form.get("again") ?? "")) return { error: "The two new passwords are not the same." };
  return change(async () => {
    const { token, expiresAtUtc } = await (await post("/auth/password", { current: String(form.get("current") ?? ""), next })).json();
    (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(expiresAtUtc) });
  });
}
