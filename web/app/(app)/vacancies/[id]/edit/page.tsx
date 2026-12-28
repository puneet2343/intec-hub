import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Screen } from "@/components/ui";
import { ApiError, get, getMe, getOptions, whole } from "@/lib/api";
import type { Vacancy } from "@/lib/types";
import { VacancyForm } from "../../new/vacancy-form";

export const metadata: Metadata = { title: "Change vacancy" };

export default async function Page({ params }: PageProps<"/vacancies/[id]/edit">) {
  const id = whole((await params).id);
  if (!id) notFound();
  const [me, options, vacancy] = await Promise.all([getMe(), getOptions(), get<Vacancy>(`/vacancies/${id}`).catch((e) => { if (e instanceof ApiError && e.status === 404) notFound(); throw e; })]);
  if (!vacancy.canEdit || vacancy.status !== "Open") redirect(`/vacancies/${id}`);
  return (
    <Screen title="Change vacancy" meta={vacancy.reference} text={`${vacancy.reference}, ${vacancy.title}`} back={{ href: `/vacancies/${id}`, label: "Back to the vacancy" }}>
      <VacancyForm options={options} chooseConsultant={me.role !== "Consultant"} vacancy={vacancy} />
    </Screen>
  );
}
