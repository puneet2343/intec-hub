import { askAs, DEMO, getVisitor, recall, remember, revisionOf, saveVisitor, sendCopy } from "@/lib/demo";

const no = (status: number) => new Response(null, { status });
const copy = (data: ArrayBuffer, revision: number) =>
  new Response(data, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, no-store", "X-Demo-Rev": String(revision) } });

/** The browser asks for the newest copy of its demo data and says which one it has. */
export async function GET(request: Request) {
  const have = new URL(request.url).searchParams.get("have");
  const visitor = await getVisitor();
  if (!DEMO || !visitor) return no(404);
  if (have === String(visitor.revision)) return no(204);
  const known = await recall(visitor);
  if (known) return copy(known.data, known.revision);
  const response = await askAs(visitor, "/demo/data");
  if (response === "restore") return no(409);
  if (!response.ok) return no(response.status);
  const [data, revision] = [await response.arrayBuffer(), revisionOf(response)!];
  await remember(visitor.id, revision, data);
  return copy(data, revision);
}

/** The browser gives the copy back, because the server has forgotten it. The API checks the signature. */
export async function POST(request: Request) {
  const visitor = await getVisitor();
  if (!DEMO || !visitor) return no(404);
  const data = await request.arrayBuffer();
  const response = await sendCopy(visitor, data);
  if (!response.ok) return no(response.status);
  const revision = revisionOf(response)!;
  await saveVisitor({ ...visitor, revision });
  if (revision === visitor.revision) await remember(visitor.id, revision, data);
  return no(204);
}
