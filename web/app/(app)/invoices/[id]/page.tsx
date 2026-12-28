import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { InvoiceBadge, InvoiceStep } from "@/components/invoice-step";
import { PrintButton } from "@/components/print-button";
import { Field, Screen } from "@/components/ui";
import { ApiError, get, whole } from "@/lib/api";
import { date, pounds2 } from "@/lib/format";
import type { InvoiceDetail } from "@/lib/types";

export const metadata: Metadata = { title: "Invoice" };

export default async function Page({ params }: PageProps<"/invoices/[id]">) {
  const id = whole((await params).id);
  if (!id) notFound();
  const x = await load(id);
  return (
    <Screen title={x.number} meta={x.client} back={{ href: "/invoices", label: "Back to invoices" }} phoneActions={<PrintButton phone />}
      head={
        <div className="print:hidden">
          <Link href="/invoices" className="inline-flex items-center gap-1.5 text-[14px] font-medium text-gray-500 transition-colors hover:text-primary"><ArrowLeft size={15} aria-hidden="true" />Back to invoices</Link>
          <div className="mt-3 flex items-start justify-between gap-4"><div className="flex items-center gap-2.5"><h1 className="font-heading text-[24px] font-bold tracking-[-0.03em] text-secondary">{x.number}</h1><InvoiceBadge x={x} /></div><div className="flex items-center gap-2"><PrintButton />{x.canEdit && <InvoiceStep x={x} big />}</div></div>
        </div>
      }>
      {x.canEdit && x.status !== "Paid" && <div className="mb-3 flex items-center justify-between lg:hidden"><InvoiceBadge x={x} /><InvoiceStep x={x} /></div>}
      <article className="report-page mx-auto mt-4 max-w-[820px] rounded-xl border border-gray-200 bg-white p-6 shadow-sm max-lg:mt-0 sm:p-10 print:mt-0 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <div className="flex items-start justify-between gap-6">
          <div><Image src="/logo.svg" alt="Intec Select" width={130} height={48} /><p className="mt-3 text-[13px] leading-5 text-gray-500">Concept project, not a real invoice.<br />Nobody has to pay this.</p></div>
          <div className="text-right"><p className="font-heading text-[26px] font-bold tracking-[-0.03em] text-secondary">Invoice</p><p className="text-[14px] font-semibold text-primary">{x.number}</p></div>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-5 border-y border-gray-200 py-5 sm:grid-cols-4">
          <Field label="For">{x.client}{x.clientLocation && `, ${x.clientLocation}`}</Field><Field label="Issued">{x.status === "Draft" ? `Planned for ${date(x.issuedOn)}` : date(x.issuedOn)}</Field><Field label="Due">{date(x.dueOn)}</Field><Field label="Consultant">{x.consultant}</Field>
        </div>
        <table className="mt-6 w-full text-[14px]">
          <thead><tr className="border-b border-gray-200 text-left text-[12px] uppercase tracking-[0.045em] text-gray-500"><th className="pb-2 font-semibold">Description</th><th className="pb-2 text-right font-semibold">Amount</th></tr></thead>
          <tbody><tr className="border-b border-gray-100 align-top"><td className="py-4 pr-4"><p className="font-semibold text-secondary">{x.text}</p><p className="mt-0.5 text-gray-500"><Link href={`/vacancies/${x.vacancyId}`} className="hover:text-primary">{x.title}, {x.reference}</Link></p><p className="text-gray-500">Candidate: {x.candidate}</p></td><td className="py-4 text-right font-semibold tabular-nums text-secondary">{pounds2(x.amount)}</td></tr></tbody>
        </table>
        <dl className="ml-auto mt-5 w-full max-w-[300px] space-y-2 text-[14px]">
          <div className="flex justify-between text-gray-600"><dt>Before VAT</dt><dd className="tabular-nums">{pounds2(x.amount)}</dd></div><div className="flex justify-between text-gray-600"><dt>VAT 20%</dt><dd className="tabular-nums">{pounds2(x.vat)}</dd></div>
          <div className="flex justify-between border-t border-gray-200 pt-3 text-[18px] font-bold text-secondary"><dt>Total</dt><dd className="tabular-nums">{pounds2(x.total)}</dd></div>
        </dl>
        {x.paidOn && <p className="mt-6 rounded-lg bg-emerald-50 px-4 py-3 text-[14px] font-semibold text-emerald-800">Paid on {date(x.paidOn)}. Thank you.</p>}
      </article>
    </Screen>
  );
}

async function load(id: number) {
  try {
    return await get<InvoiceDetail>(`/invoices/${id}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) notFound();
    throw error;
  }
}
