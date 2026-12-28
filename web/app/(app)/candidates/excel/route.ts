import type { NextRequest } from "next/server";
import { passFile } from "@/lib/files";

export const GET = (request: NextRequest) => passFile(`/candidates/excel${request.nextUrl.search}`);
