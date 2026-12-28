import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, CircleAlert, Download, FileClock, ReceiptText, Send } from "lucide-react";
import { DataTable, Two } from "@/components/data-table";
import { InvoiceBadge, InvoiceStep } from "@/components/invoice-step";
import { ListFilters } from "@/components/list-filters";
import { Refresh } from "@/components/refresh";
import { BarLink, headButton, Screen, StatRow } from "@/components/ui";
import { get, getMe, oneOf, query, readSearch, whole } from "@/lib/api";
import { count, date, plural, pounds2, shortMoney } from "@/lib/format";
import type { Invoice, InvoiceTotals, InvoiceView, Page as PageOf } from "@/lib/types";

export const metadata: Metadata = { title: "Invoices" };

const views: InvoiceView[] = ["Draft", "Sent", "Overdue", "Paid"];

export default async function Page({ searchParams }: PageProps<"/invoices">) {
  const [search, me] = await Promise.all([readSearch(searchParams, "q", "view", "page"), getMe()]);
  if (me.role === "Resourcer") notFound();
  const manager = me.role !== "Consultant";
  const view = oneOf(search.view, views);
  const [data, n] = await Promise.all([get<PageOf<Invoice>>(`/invoices${query({ q: search.q, view, page: whole(search.page) })}`), get<InvoiceTotals>(`/invoices/totals${query({ q: search.q })}`)]);
  const total = n.draft.count + n.sent.count + n.overdue.count + n.paid.count;
  const excel = `/invoices/excel${query({ q: search.q, view })}`;
  const name = (x: Invoice) => <Link href={`/invoices/${x.id}`} className="font-semibold text-secondary hover:text-primary">{x.number}</Link>;
  return (
    <Screen title="Invoices" count={count(total)} text={manager ? "Made by every placement. Contracts are billed every month. All amounts are before VAT." : "The invoices of your own placements. All amounts are before VAT."}
      actions={<><Refresh /><a href={excel} download className={headButton()}><Download size={15} aria-hidden="true" />Export Excel</a></>} phoneActions={<><Refresh phone /><BarLink href={excel} download label="Export Excel" icon={<Download size={18} />} /></>}>
      <StatRow items={[
        { label: "Overdue", short: "Overdue", value: shortMoney(n.overdue.amount), text: plural(n.overdue.count, "invoice"), icon: <CircleAlert size={18} /> }, { label: "Waiting for payment", short: "Waiting", value: shortMoney(n.sent.amount), text: plural(n.sent.count, "invoice"), icon: <Send size={18} /> },
        { label: "Not sent yet", short: "Drafts", value: shortMoney(n.draft.amount), text: plural(n.draft.count, "draft"), icon: <FileClock size={18} /> }, { label: "Paid", short: "Paid", value: shortMoney(n.paid.amount), text: plural(n.paid.count, "invoice"), icon: <BadgeCheck size={18} /> },
      ]} />
      <ListFilters what="invoices" hint="Number, client or candidate" values={{ q: search.q ?? "", view: view ?? "" }}
        chips={{ name: "view", label: "Status", options: [{ value: "", label: "All", count: total }, { value: "Overdue", label: "Overdue", count: n.overdue.count }, { value: "Sent", label: "Sent", count: n.sent.count }, { value: "Draft", label: "Drafts", count: n.draft.count }, { value: "Paid", label: "Paid", count: n.paid.count }] }} />
      <DataTable title="Invoice records" data={data} href={(page) => `/invoices${query({ q: search.q, view, page })}`} empty={{ title: "No invoices found", text: "Place a candidate and the invoices appear here.", icon: <ReceiptText size={20} /> }}
        columns={[
          { name: "Number", cell: name }, { name: "Client", cell: (x) => <Two top={x.client} bottom={x.text} max={230} /> }, { name: "Candidate", cell: (x) => <span className="whitespace-nowrap">{x.candidate}</span>, wide: true },
          { name: "Issued", cell: (x) => <span className="whitespace-nowrap">{date(x.issuedOn)}</span> }, { name: "Due", cell: (x) => <span className="whitespace-nowrap">{date(x.dueOn)}</span> },
          { name: "Amount", right: true, cell: (x) => <b className="font-semibold tabular-nums">{pounds2(x.amount)}</b> }, { name: "Status", cell: (x) => <InvoiceBadge x={x} /> },
          ...(manager ? [{ name: "Next step", right: true, cell: (x: Invoice) => <span className="flex justify-end"><InvoiceStep x={x} /></span> }] : []),
        ]}
        line={(x) => <Link href={`/invoices/${x.id}`} className="block py-3 pl-3.5 pr-3 active:bg-gray-50"><span className="flex justify-between gap-2"><span className="truncate text-[15px] font-semibold text-secondary">{x.client}</span><span className="text-[15px] font-semibold tabular-nums text-secondary">{pounds2(x.amount)}</span></span><span className="mt-1 flex items-center justify-between gap-2 text-[13px] text-gray-500"><span className="truncate">{x.number} · due {date(x.dueOn)}</span><InvoiceBadge x={x} /></span></Link>} />
    </Screen>
  );
}
