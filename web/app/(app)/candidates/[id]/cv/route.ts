import { whole } from "@/lib/api";
import { passFile } from "@/lib/files";

export async function GET(_: Request, { params }: RouteContext<"/candidates/[id]/cv">) {
  return passFile(`/candidates/${whole((await params).id) ?? 0}/cv`);
}
