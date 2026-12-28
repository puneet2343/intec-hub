import type { CandidateState } from "./types";

export const stateName: Record<CandidateState, string> = { Available: "Available", InProcess: "In process", Placed: "Placed" };
export const stateTone = { Available: "neutral", InProcess: "info", Placed: "success" } as const;
