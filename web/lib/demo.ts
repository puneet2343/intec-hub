import "server-only";
import { randomBytes } from "node:crypto";
import { getCache } from "@vercel/functions";
import { cookies } from "next/headers";

/**
 * The online demo has no shared database. Every visitor has an own copy of the made-up data: the API works on it, and the browser keeps it.
 * A cookie holds the visitor and the revision, which counts the changes. When the API has forgotten a visitor, it gets the copy back.
 */
export const DEMO = process.env.DEMO === "1";
export const DEMO_COOKIE = "hub_demo";
/** proxy.ts writes the address of the page here, so a visitor can come back to it. */
export const PATH_HEADER = "x-hub-path";
export const API = `${(process.env.API_URL ?? "http://localhost:5090").replace(/\/+$/, "")}/api`;

export type Visitor = { id: string; revision: number };
export const headerFor = (v: Visitor) => ({ "X-Demo": `${v.id}.${v.revision}` });
export const newVisitor = (): Visitor => ({ id: randomBytes(16).toString("hex"), revision: 0 });

export async function getVisitor(): Promise<Visitor | null> {
  const found = /^([0-9a-f]{32})\.(\d{1,9})$/.exec((await cookies()).get(DEMO_COOKIE)?.value ?? "");
  return found && { id: found[1], revision: Number(found[2]) };
}

/** Only works in a server action or a route handler, like every change of a cookie. */
export async function saveVisitor(v: Visitor) {
  (await cookies()).set(DEMO_COOKIE, `${v.id}.${v.revision}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 24 * 3600 });
}

export const revisionOf = (response: Response) => { const x = response.headers.get("X-Demo-Rev"); return x === null ? null : Number(x); };

/** The API of the demo sleeps when nobody is there. The sign-in page wakes it up, so signing in does not have to wait for it. */
export const wakeUp = () => fetch(API.replace(/\/api$/, "/health")).then(() => {}, () => {});

type Copy = { revision: number; data: ArrayBuffer };
/**
 * The newest copies, for a while. Several servers run at the same time, and with these they all know a visitor.
 * Only when both places have forgotten it, the browser has to help. On Vercel getCache() is shared by all servers of the region.
 */
const shared = globalThis as typeof globalThis & { demoCopies?: Map<string, Copy> };
const near = (shared.demoCopies ??= new Map());
const far = () => getCache({ namespace: "intec-hub-demo" });
const HOUR = 3600, MAX_FAR = 1_400_000; // one entry may have 2 MB, and as text a copy grows by a third

export async function remember(id: string, revision: number, data: ArrayBuffer) {
  near.delete(id);
  near.set(id, { revision, data });
  if (near.size > 40) near.delete(near.keys().next().value!);
  if (data.byteLength <= MAX_FAR) await far().set(id, { revision, data: Buffer.from(data).toString("base64") }, { ttl: 6 * HOUR, name: "demo copy" }).catch(() => {});
}

/** The copy of this visitor with all changes in it, or nothing. */
export async function recall(v: Visitor): Promise<Copy | null> {
  const here = near.get(v.id);
  if (here && here.revision >= v.revision) return here;
  const found = await far().get(v.id).catch(() => null) as { revision: number; data: string } | null | undefined;
  if (!found || !(found.revision >= v.revision)) return null;
  const bytes = Buffer.from(found.data, "base64");
  const copy = { revision: found.revision, data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
  near.set(v.id, copy);
  return copy;
}

export const sendCopy = (v: Visitor, data: ArrayBuffer) => fetch(`${API}/demo/data`, { method: "POST", headers: { ...headerFor(v), "Content-Type": "application/octet-stream" }, body: data });

const forgotten = async (response: Response) => response.status === 409 && (await response.clone().json().catch(() => null))?.code === "restore";

/** Asks the API as this visitor. "restore" means that only the browser can help. */
export async function askAs(v: Visitor, path: string, init?: RequestInit): Promise<Response | "restore"> {
  const method = init?.method ?? "GET";
  const headers = new Headers(init?.headers);
  for (const [name, value] of Object.entries(headerFor(v))) headers.set(name, value);
  if (method !== "GET") headers.set("X-Demo-Want", "1");
  const response = await fetch(API + path, { ...init, headers });
  if (!(await forgotten(response))) return unpack(v, response);

  // This server does not know the visitor. It gets the copy in front of the same request, so it does not matter which server answers.
  const copy = await recall(v);
  if (!copy) return "restore";
  const body = new Response(init?.body ?? null); // also turns a form with a file into bytes
  const type = headers.get("Content-Type") ?? body.headers.get("Content-Type");
  if (type) headers.set("Content-Type", type);
  headers.set("X-Demo-Copy", String(copy.data.byteLength));
  headers.set("X-Demo-Method", method);
  const again = await fetch(API + path, { ...init, method: "POST", headers, body: new Blob([copy.data, await body.arrayBuffer()]) });
  return (await forgotten(again)) ? "restore" : unpack(v, again);
}

/** After a change the API sends "answer, then new copy". The copy is kept, and the answer looks like any other. */
async function unpack(v: Visitor, response: Response): Promise<Response> {
  const [status, length] = (response.headers.get("X-Demo-Answer") ?? "").split(".").map(Number);
  if (!status) return response;
  const all = await response.arrayBuffer();
  if (all.byteLength > length) await remember(v.id, revisionOf(response)!, all.slice(length));
  const headers = new Headers(response.headers);
  headers.delete("Content-Length");
  return new Response(status === 204 ? null : all.slice(0, length), { status, headers });
}
