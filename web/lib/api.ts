import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { API, askAs, DEMO, getVisitor, PATH_HEADER, revisionOf, saveVisitor } from "./demo";
import { COOKIE } from "./session";
import type { Options, Person, SharedPage } from "./types";

/** The API said no, with a sentence that can be shown to the user. */
export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

/** Every call to the API goes through here. The browser never sees the token or the address of the API. */
export async function call(path: string, init?: RequestInit): Promise<Response> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) redirect("/login");
  const response = await ask(path, { ...init, headers: { ...init?.headers, Authorization: `Bearer ${token}` } });
  if (!response) redirect("/login");
  if (response.status === 401) redirect("/login?ended=1");
  if (!response.ok) throw new ApiError(response.status, await errorText(response));
  return response;
}

/** One request to the API. In the online demo it is made in the name of the visitor, see demo.ts. Nothing comes back when there is no visitor. */
async function ask(path: string, init?: RequestInit): Promise<Response | null> {
  if (!DEMO) return fetch(API + path, init);
  const visitor = await getVisitor();
  if (!visitor) return null;
  const changes = (init?.method ?? "GET") !== "GET";
  const response = await askAs(visitor, path, init);
  if (response === "restore") redirect(`/restore${query({ back: (await headers()).get(PATH_HEADER) ?? "/", again: changes ? 1 : undefined })}`);
  const revision = revisionOf(response);
  if (changes && revision !== null) await saveVisitor({ ...visitor, revision });
  return response;
}

export async function errorText(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (body && typeof body === "object" && "message" in body && typeof body.message === "string") return body.message;
  return response.status === 403 ? "Your account may not do this." : "Something went wrong. Please try again.";
}

export const get = async <T,>(path: string): Promise<T> => (await call(path)).json();

export const post = (path: string, body: unknown, method = "POST") =>
  call(path, { method, body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });

/** cache(): one request to the API per page view, however many components ask. */
export const getMe = cache(() => get<Person>("/auth/me"));
export const getOptions = cache(() => get<Options>("/options"));

/** Builds "?a=1&b=2" and leaves out what is empty. */
export function query(values: Record<string, string | number | undefined>): string {
  const used = Object.entries(values).filter(([, v]) => v !== undefined && v !== "");
  return used.length ? `?${new URLSearchParams(used.map(([k, v]) => [k, String(v)]))}` : "";
}

type Search = Promise<Record<string, string | string[] | undefined>>;
/** Reads the address bar. A value given twice counts once. */
export async function readSearch<K extends string>(search: Search, ...names: K[]): Promise<Partial<Record<K, string>>> {
  const all = await search;
  return Object.fromEntries(names.map((n) => [n, [all[n]].flat()[0] || undefined])) as Partial<Record<K, string>>;
}
/** A whole number from the address bar, or nothing when somebody typed something else. */
export const whole = (value?: string) => (value && /^\d{1,9}$/.test(value) ? Number(value) : undefined);
export const oneOf = <T extends string>(value: string | undefined, allowed: readonly T[]) => allowed.find((x) => x === value);

/** The page of a client link. The only data that needs no sign-in: the long random token is the key. */
export async function getShared(token: string): Promise<SharedPage | null> {
  await cookies(); // always asked again, never kept
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const response = await ask(`/public/share/${token}`);
  if (!response || response.status === 404) return null;
  if (!response.ok) throw new Error("The data service does not answer.");
  return response.json();
}
