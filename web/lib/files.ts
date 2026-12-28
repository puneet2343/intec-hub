import "server-only";
import { ApiError, call } from "./api";

/** Passes a file from the API to the browser, so the browser never needs the token. */
export async function passFile(path: string) {
  try {
    const file = await call(path);
    return new Response(file.body, {
      headers: {
        "Content-Type": file.headers.get("Content-Type")!,
        "Content-Disposition": file.headers.get("Content-Disposition")!,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof ApiError) return new Response(error.message, { status: error.status });
    throw error;
  }
}
