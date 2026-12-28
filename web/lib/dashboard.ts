import "server-only";
import { call, getMe, getOptions, oneOf, query, readSearch, whole } from "./api";
import { ranges } from "./ranges";
import type { Dashboard } from "./types";

/** The dashboard and the analytics page show the same numbers in two ways. */
export async function loadDashboard(searchParams: Parameters<typeof readSearch>[0]) {
  const [search, me, options] = await Promise.all([readSearch(searchParams, "range", "who"), getMe(), getOptions()]);
  const range = oneOf(search.range, Object.keys(ranges)) ?? "12m";
  // Consultants start with their own numbers. Everybody else starts with the whole company.
  const known = search.who === "all" || options.consultants.some((x) => String(x.id) === search.who);
  const who = known ? search.who! : me.role === "Consultant" ? String(me.id) : "all";
  const response = await call(`/dashboard${query({ range, consultant: whole(who) })}`);
  const people = [{ value: "all", label: "Whole company" }, ...options.consultants.map((x) => ({ value: String(x.id), label: x.id === me.id ? `${x.name} (you)` : x.name }))];
  return { me, range, who, people, data: response.status === 204 ? null : ((await response.json()) as Dashboard) };
}
