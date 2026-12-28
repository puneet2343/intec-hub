"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_COOKIE } from "./demo";
import { COOKIE } from "./session";

/** Forgets the visitor. The next sign-in begins with the data that everybody starts with. */
export async function startAgain() {
  const all = await cookies();
  all.delete(DEMO_COOKIE);
  all.delete(COOKIE);
  redirect("/login?fresh=1");
}
