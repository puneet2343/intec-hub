import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { Link2Off } from "lucide-react";
import { Avatar, Empty, Spinner, StageBadge, TypeBadge } from "@/components/ui";
import { getShared } from "@/lib/api";
import { DEMO } from "@/lib/demo";
import { count, date, dateTime, plural } from "@/lib/format";

export const metadata: Metadata = { title: "Hiring progress", robots: { index: false, follow: false } };

/** What a client sees. No account, no menu, and no contact details of the candidates. */
export default function Page({ params }: PageProps<"/share/[token]">) {
  return (
    <main className="adm adm-root adm-classic min-h-dvh px-4 py-6 sm:px-8 sm:py-10">
      <div className="mx-auto w-full max-w-[880px]">
        <div className="flex items-center gap-3"><Image src="/logo.svg" alt="Intec Select" width={110} height={40} priority /><span className="h-6 w-px bg-gray-300" aria-hidden="true" /><span className="text-[14px] font-semibold text-secondary">Hiring progress</span></div>
        <Suspense fallback={<p className="flex items-center justify-center gap-2 py-24 text-[14px] text-gray-500"><Spinner />Loading</p>}><Progress params={params} /></Suspense>
        <footer className="mt-8 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[12px] text-gray-500"><span>Concept project by Puneet Shukla, not an official Intec Select site.</span><span>All people and numbers are made up.</span></footer>
      </div>
    </main>
  );
}

async function Progress({ params }: { params: Promise<{ token: string }> }) {
  const data = await getShared((await params).token);
  if (!data) return <div className="mt-6 rounded-xl border border-gray-200 bg-white shadow-sm"><Empty icon={<Link2Off size={20} />} title="This link does not work any more">{DEMO ? "In this demo a link only opens in the browser that made it." : "Please ask your consultant for a new one."}</Empty></div>;
  return (
    <>
      <h1 className="mt-7 font-heading text-[27px] font-bold tracking-[-0.03em] text-secondary">{data.client}</h1>
      <p className="mt-1 text-[14px] leading-5 text-gray-500">{plural(data.vacancies.length, "open vacancy", "open vacancies")}, {plural(data.filledThisYear, "job")} filled this year. Your consultant is {data.consultant}.</p>
      {data.vacancies.length === 0 && <div className="mt-5 rounded-xl border border-gray-200 bg-white shadow-sm"><Empty title="No open vacancies">Your consultant is happy to start the next search.</Empty></div>}
      <div className="mt-5 space-y-4">
        {data.vacancies.map((v) => (
          <section key={v.reference} className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 pt-4"><h2 className="text-[17px] font-semibold text-secondary">{v.title}</h2><TypeBadge value={v.type} /><span className="text-[13px] text-gray-500 sm:ml-auto">{v.reference}, {v.location}, open since {date(v.openedOn)}</span></div>
            <dl className="mt-4 grid grid-cols-3 divide-x divide-gray-100 border-y border-gray-100 text-center">{[["Submitted", v.submitted], ["Interview", v.interview], ["Offer", v.offer]].map(([l, n]) => <div key={l} className="py-3"><dd className="text-[22px] font-bold tabular-nums text-secondary">{count(Number(n))}</dd><dt className="text-[13px] text-gray-500">{l}</dt></div>)}</dl>
            {v.people.length > 0 ? <ul className="divide-y divide-gray-100">{v.people.map((x, i) => <li key={i} className="flex items-center gap-3 px-5 py-3"><Avatar name={x.name} /><div className="min-w-0 flex-1"><p className="text-[14px] font-semibold text-secondary">{x.name}</p><p className="truncate text-[13px] text-gray-500">{x.jobTitle}{x.interviewAtUtc && ` · interview ${dateTime(x.interviewAtUtc)}`}</p></div><StageBadge value={x.stage} /></li>)}</ul>
              : <p className="px-5 py-4 text-[14px] text-gray-500">{v.submitted ? "We sent you the first people. Tell us who you want to meet." : "The search has started."}</p>}
          </section>
        ))}
      </div>
      <p className="mt-5 text-[13px] text-gray-500">This page works until {dateTime(data.expiresAtUtc)}. Please do not pass it on.</p>
    </>
  );
}
