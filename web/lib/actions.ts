"use server";

import { refresh, revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError, call, errorText, get, post, query } from "./api";
import { API, askAs, DEMO, getVisitor, newVisitor, revisionOf, saveVisitor } from "./demo";
import { COOKIE } from "./session";
import type { Candidate, ImportPreview, Page, Person } from "./types";

// Every permission is checked by the C# API. These functions only pass on what the browser sent.

export type Result = { error: string } | null;
const text = (form: FormData, name: string) => String(form.get(name) ?? "");
const number = (form: FormData, name: string) => {
  const value = Number(text(form, name).replace(/[£,\s]/g, ""));
  return Number.isFinite(value) ? value : 0;
};

/** Runs a change. Turns a "no" from the API into a message and shows the newest data either way. */
async function change(work: () => Promise<unknown>): Promise<Result> {
  let result: Result = null;
  try {
    await work();
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    result = { error: error.message };
  }
  refresh();
  return result;
}

export type SignInResult = { error: string } | { done: true } | null;
export async function signIn(_: SignInResult, form: FormData): Promise<SignInResult> {
  let response: Response | "restore";
  const visitor = DEMO ? ((await getVisitor()) ?? newVisitor()) : null;
  try {
    const init = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userName: text(form, "userName"), password: text(form, "password") }) };
    response = visitor ? await askAs(visitor, "/auth/login", init) : await fetch(`${API}/auth/login`, init);
  } catch {
    return { error: "The data service does not answer. Please try again in a minute." };
  }
  if (response === "restore") redirect(`/restore${query({ back: "/login?restored=1" })}`);
  if (visitor) await saveVisitor({ ...visitor, revision: revisionOf(response) ?? visitor.revision });
  if (!response.ok) return { error: await errorText(response) };
  const { token, expiresAtUtc }: { token: string; expiresAtUtc: string; user: Person } = await response.json();
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(expiresAtUtc),
  });
  return { done: true };
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

export async function moveCandidate(submissionId: number, version: string, _: Result, form: FormData): Promise<Result> {
  const stage = text(form, "stage");
  return change(() => post(`/submissions/${Number(submissionId)}/move`, { stage, version, agreedPay: stage === "Placed" ? number(form, "agreedPay") : null, startsOn: stage === "Placed" ? text(form, "startsOn") || null : null }));
}

export async function putForward(vacancyId: number, candidateId: number): Promise<Result> {
  return change(() => post(`/vacancies/${Number(vacancyId)}/submissions`, { candidateId }));
}

/** People who can still be put forward for this vacancy. */
export async function findCandidates(vacancyId: number, area: string, q: string): Promise<Candidate[]> {
  return (await get<Page<Candidate>>(`/candidates${query({ q: q.slice(0, 80), area, notOn: Number(vacancyId) })}`)).items;
}

export async function setActive(userId: number, isActive: boolean): Promise<Result> {
  return change(() => post(`/team/${Number(userId)}`, { isActive }, "PATCH"));
}

/** Saves a new vacancy, or changes an old one when the form has its number. */
export async function saveVacancy(_: Result, form: FormData): Promise<Result> {
  const contract = text(form, "type") === "Contract";
  const old = number(form, "id");
  let id: number;
  try {
    const response = await post(old ? `/vacancies/${old}` : "/vacancies", {
      title: text(form, "title"), clientId: number(form, "clientId"), consultantId: number(form, "consultantId") || null, type: text(form, "type"),
      area: text(form, "area"), location: text(form, "location"), workplace: text(form, "workplace"), payFrom: number(form, "payFrom"), payTo: number(form, "payTo"),
      months: contract ? Math.trunc(number(form, "months")) : null, outsideIr35: contract ? form.has("outsideIr35") : null,
      description: text(form, "description"), skillIds: form.getAll("skillIds").map(Number), version: text(form, "version") || null,
    }, old ? "PUT" : "POST");
    id = old || (await response.json()).id;
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    throw error;
  }
  revalidatePath("/", "layout"); // the browser may still hold the vacancy as it was before
  redirect(`/vacancies/${id}?new=${old ? "changed" : "1"}`);
}

export type UploadResult = { error: string } | { preview: ImportPreview };
async function sendFile(path: string, form: FormData): Promise<UploadResult> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file first." };
  const body = new FormData();
  body.set("file", file, file.name);
  try {
    return { preview: await (await call(path, { method: "POST", body })).json() };
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    throw error;
  }
}
export async function checkFile(form: FormData) {
  return sendFile("/imports/candidates/check", form);
}
export async function saveFile(form: FormData) {
  const result = await sendFile("/imports/candidates", form);
  refresh();
  return result;
}
