import type { VacancyStatus } from "./types";

export const jobTypes = ["Permanent", "Contract", "Executive"] as const;
export const statuses: VacancyStatus[] = ["Open", "Filled", "Closed"];
export const sorts = { Oldest: "Oldest first", MostCandidates: "Most candidates" } as const;
/** A real date from the address bar, or nothing. */
export const day = (x?: string) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)) ? x : undefined);
export const choices = (values: readonly string[]) => values.map((x) => ({ value: x, label: x }));
