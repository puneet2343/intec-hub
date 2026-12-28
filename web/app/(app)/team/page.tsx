import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Refresh } from "@/components/refresh";
import { Screen } from "@/components/ui";
import { get, getMe } from "@/lib/api";
import { count } from "@/lib/format";
import type { TeamMember } from "@/lib/types";
import { TeamList, UserForm } from "./team-list";

export const metadata: Metadata = { title: "User & Access" };

export default async function Page() {
  const me = await getMe();
  if (me.role !== "Director") notFound();
  const team = await get<TeamMember[]>("/team");
  return (
    <Screen title="User & Access" count={count(team.length)} text="Who can sign in, and what each person may do. Switching an account off signs that person out at once." actions={<><Refresh /><UserForm /></>} phoneActions={<><Refresh phone /><UserForm phone /></>}>
      <TeamList team={team} me={me.id} />
    </Screen>
  );
}
