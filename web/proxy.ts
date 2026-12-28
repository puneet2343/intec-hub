import { NextResponse, type NextRequest } from "next/server";
import { COOKIE } from "./lib/session";

const PATH_HEADER = "x-hub-path"; // the same as in lib/demo.ts

/** Only a quick check for the cookie. The API decides on every request if the token is really valid. */
export function proxy(request: NextRequest) {
  if (request.cookies.has(COOKIE)) {
    const headers = new Headers(request.headers);
    headers.set(PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.next({ request: { headers } });
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { matcher: ["/((?!login|share/|restore|demo/|_next/|icon.svg|logo.svg|logo-white.svg|robots.txt).*)"] };
