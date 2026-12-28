import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Screen } from "@/components/ui";
import { getMe, getOptions } from "@/lib/api";
import { VacancyForm } from "./vacancy-form";

export const metadata: Metadata = { title: "New vacancy" };

export default async function Page() {
  const [me, options] = await Promise.all([getMe(), getOptions()]);
  if (me.role === "Resourcer") notFound();
  return (
    <Screen title="New vacancy" text="It opens today and appears in the list and the forecast at once." back={{ href: "/vacancies", label: "Back to vacancies" }}>
      <VacancyForm options={options} chooseConsultant={me.role !== "Consultant"} />
    </Screen>
  );
}
