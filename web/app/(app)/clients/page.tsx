import type { Metadata } from "next";
import { BriefcaseBusiness, Building2, PoundSterling, Trophy } from "lucide-react";
import { Refresh } from "@/components/refresh";
import { Screen, StatRow } from "@/components/ui";
import { get, getMe, getOptions } from "@/lib/api";
import { count, shortMoney } from "@/lib/format";
import type { Client } from "@/lib/types";
import { ClientForm } from "./client-form";
import { ClientList } from "./client-list";

export const metadata: Metadata = { title: "Clients" };

export default async function Page() {
  const [clients, me, options] = await Promise.all([get<Client[]>("/clients"), getMe(), getOptions()]);
  const add = (phone: boolean) => me.role !== "Resourcer" && <ClientForm options={options} manager={me.role !== "Consultant"} phone={phone} />;
  const sum = (pick: (x: Client) => number) => clients.reduce((total, x) => total + pick(x), 0);
  return (
    <Screen title="Clients" count={count(clients.length)} text="Companies we recruit for, with everything since the first vacancy." actions={<><Refresh />{add(false)}</>} phoneActions={<><Refresh phone />{add(true)}</>}>
      <StatRow items={[
        { label: "Clients", short: "Clients", value: count(clients.length), text: `${count(clients.filter((x) => x.open > 0).length)} hiring now`, icon: <Building2 size={18} /> },
        { label: "Open vacancies", short: "Open", value: count(sum((x) => x.open)), text: "at all clients", icon: <BriefcaseBusiness size={18} /> },
        { label: "Placements", short: "Placed", value: count(sum((x) => x.placements)), text: "all time", icon: <Trophy size={18} /> },
        { label: "Fees", short: "Fees", value: shortMoney(sum((x) => x.fees)), text: "all time", icon: <PoundSterling size={18} /> },
      ]} />
      <ClientList clients={clients} />
    </Screen>
  );
}
