import type { Metadata } from "next";
import { Refresh } from "@/components/refresh";
import { Screen } from "@/components/ui";
import { get, getMe, getOptions, query, readSearch, whole } from "@/lib/api";
import { count } from "@/lib/format";
import type { PipelineCard } from "@/lib/types";
import { PipelineBoard } from "./pipeline-board";

export const metadata: Metadata = { title: "Pipeline" };

export default async function Page({ searchParams }: PageProps<"/pipeline">) {
  const [search, me, options] = await Promise.all([readSearch(searchParams, "who"), getMe(), getOptions()]);
  // Consultants start with their own work, everybody else with the whole company.
  const who = search.who === "all" ? undefined : (options.consultants.find((x) => x.id === whole(search.who))?.id ?? (me.role === "Consultant" ? me.id : undefined));
  const cards = await get<PipelineCard[]>(`/pipeline${query({ consultant: who })}`);
  return (
    <Screen title="Pipeline" count={count(cards.length)} text="Everybody who is in a process now. Drag a card one column to the right, or use its button." actions={<Refresh />} phoneActions={<Refresh phone />}>
      <PipelineBoard cards={cards} who={who ? String(who) : "all"} people={options.consultants} />
    </Screen>
  );
}
