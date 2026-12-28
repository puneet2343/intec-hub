import { BadgeCheck, Send } from "lucide-react";
import type { InvoiceStatus } from "@/lib/types";
import { stepInvoice } from "@/lib/work";
import { FormDialog } from "./form";
import { Badge } from "./ui";

export const InvoiceBadge = ({ x }: { x: { status: InvoiceStatus; overdue: boolean } }) => <Badge tone={x.overdue ? "danger" : x.status === "Paid" ? "success" : x.status === "Sent" ? "info" : "neutral"}>{x.overdue ? "Overdue" : x.status}</Badge>;

/** The one step that is possible now. */
export function InvoiceStep({ x, big }: { x: { id: number; number: string; status: InvoiceStatus }; big?: boolean }) {
  if (x.status === "Paid") return null;
  const send = x.status === "Draft";
  return (
    <FormDialog trigger={{ label: send ? "Mark as sent" : "Mark as paid", name: `Mark ${x.number} as ${send ? "sent" : "paid"}`, look: big ? "primary" : "small", icon: send ? <Send size={14} aria-hidden="true" /> : <BadgeCheck size={15} aria-hidden="true" /> }}
      icon={send ? <Send size={20} /> : <BadgeCheck size={20} />} title={send ? `Was ${x.number} sent?` : `Was ${x.number} paid?`} submit={send ? "Mark as sent" : "Mark as paid"} success={`${x.number} is marked as ${send ? "sent" : "paid"}.`}
      text={send ? "The invoice gets the date of today and the time to pay starts. The app does not send emails itself." : "The invoice is closed with the date of today. This cannot be undone."} action={stepInvoice.bind(null, x.id, send ? "send" : "pay")} />
  );
}
